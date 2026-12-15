import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Send } from 'lucide-react';
import { submitCompanyContact } from '@linearbits/shared';
import { GlassCard } from '@/surfaces/marketing/company-site/components/GlassCard';
import { GradientBlob } from '@/surfaces/marketing/company-site/components/GradientBlob';
import { Reveal } from '@/surfaces/marketing/company-site/components/Reveal';
import { COMPANY } from '@/surfaces/marketing/company-site/data/company';
import {
  contactErrors,
  readContactForm,
  type ContactField,
} from '@/surfaces/marketing/company-site/lib/contact';

type Status = 'idle' | 'sending' | 'sent' | 'error';

const FIELD =
  'w-full rounded-xl border border-edge bg-bg/40 px-4 py-3 text-sm text-ink placeholder:text-ink3 outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/30 aria-[invalid=true]:border-gold aria-[invalid=true]:ring-gold/30';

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

  // Move focus to the confirmation when the message is sent, so screen-reader
  // and keyboard users are taken to the result.
  useEffect(() => {
    if (status === 'sent') successRef.current?.focus();
  }, [status]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sendingRef.current) return;
    const form = e.currentTarget;
    const { name, email, message } = readContactForm(form);
    // One message per field that is missing or past the server's limits, so the
    // note is never refused after the round trip.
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

  return (
    <section id="contact" className="relative py-14">
      <GradientBlob
        id="contact-a"
        className="left-[-6%] bottom-[-4%] aspect-square w-[min(26rem,100%)]"
        from="var(--accent)"
        to="var(--bg-3)"
      />

      <div className="shell grid items-start gap-12 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <span className="eyebrow">Say hello</span>
          <h2 className="mt-4 text-balance text-3xl font-bold leading-tight sm:text-4xl">
            Have an idea for a service that would make life{' '}
            <span className="text-gradient">lighter</span>?
          </h2>
          <p className="mt-5 max-w-md text-pretty text-base leading-relaxed text-ink2">
            Partnerships, press, feedback, or a friction you wish someone would fix — we read every
            note. It routes straight through our own backend.
          </p>
          <a
            href={`mailto:${COMPANY.email}`}
            className="mt-6 inline-block font-brand text-sm text-accent underline-offset-4 hover:underline"
          >
            {COMPANY.email}
          </a>
        </div>

        <Reveal>
          <GlassCard hover={false} className="rounded-panel p-6 sm:p-8">
            {status === 'sent' ? (
              <div role="status" className="flex flex-col items-center gap-3 py-10 text-center">
                <CheckCircle2 className="h-12 w-12 text-accent" aria-hidden="true" />
                <h3
                  ref={successRef}
                  tabIndex={-1}
                  className="text-xl font-semibold text-ink outline-none"
                >
                  Message sent — thank you.
                </h3>
                <p className="max-w-sm text-sm text-ink2">
                  We’ll get back to you at the email you provided. In the meantime, the app is free
                  to explore.
                </p>
                <button
                  type="button"
                  className="btn btn-ghost mt-2"
                  onClick={() => setStatus('idle')}
                >
                  Send another
                </button>
              </div>
            ) : (
              <form
                onSubmit={(event) => void onSubmit(event)}
                className="flex flex-col gap-4"
                noValidate
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-ink2">Name</span>
                    <input
                      name="name"
                      type="text"
                      autoComplete="name"
                      className={FIELD}
                      placeholder="Ada Lovelace"
                      aria-invalid={invalid.has('name') || undefined}
                      aria-describedby={describedBy}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-ink2">Email</span>
                    <input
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
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-ink2">Message</span>
                  <textarea
                    name="message"
                    rows={4}
                    className={FIELD}
                    placeholder="What’s on your mind?"
                    aria-invalid={invalid.has('message') || undefined}
                    aria-describedby={describedBy}
                  />
                </label>

                {status === 'error' && (
                  <p
                    id="contact-error"
                    role="alert"
                    className="rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-sm text-gold"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="btn btn-primary self-start"
                  disabled={status === 'sending'}
                >
                  {status === 'sending' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Sending…
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" aria-hidden="true" />
                      Send message
                    </>
                  )}
                </button>
              </form>
            )}
          </GlassCard>
        </Reveal>
      </div>
    </section>
  );
}
