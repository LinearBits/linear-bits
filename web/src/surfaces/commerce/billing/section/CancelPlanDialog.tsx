import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2Icon } from 'lucide-react';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { RadioGroupStacked, RadioGroupStackedItem } from '@linearbits/design/ui/FormCard';
import { DialogFooter, DialogHeader, DialogSection } from '@linearbits/design/ui/SectionedDialog';
import { RADIUS_SHELL } from '@linearbits/design/ui/typography';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  fetchCancelOffers,
  postCancelIntent,
  type CancelOffer,
  type CancelReason,
} from '@/platform';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';

const REASONS: readonly { value: CancelReason; label: string }[] = [
  { value: 'too_expensive', label: 'It costs more than I want to spend' },
  { value: 'not_using', label: 'I am not using it enough' },
  { value: 'missing_feature', label: 'Something I need is missing' },
  { value: 'done_interviewing', label: 'I am done interviewing' },
  { value: 'other', label: 'Something else' },
];

/**
 * The step before the Stripe portal. Cancellation itself stays in the portal
 * (card, cycle, and consent live there); this asks why, once, and offers the
 * two things that most often change the answer — a smaller bill, or a longer
 * cycle — before handing over. The reason is a closed set on purpose: a free
 * text reason is a place to type an email address into a metrics table, so
 * the note is optional and short.
 */
export function CancelPlanDialog({
  open,
  planName,
  onClose,
  onContinueToPortal,
  onKept,
}: {
  open: boolean;
  /** The plan being cancelled, from the live catalog. */
  planName: string;
  onClose: () => void;
  /** Records the intent first; the portal is where the cancellation lands. */
  onContinueToPortal: () => void;
  /** The retention discount landed: the host's plan and price are now stale. */
  onKept?: () => void;
}) {
  const runtime = useAppRuntime();
  const titleId = useId();
  const noteId = useId();
  const [reason, setReason] = useState<CancelReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'discount' | 'switch_yearly' | 'cancel' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState(false);
  const doneRef = useRef<HTMLButtonElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Escape matches the disabled "Never mind" while a write is in flight; a
  // dialog that closed anyway (host-driven) must not navigate to the portal.
  const openRef = useRef(open);
  openRef.current = open;
  useFocusTrap(open, panelRef, {
    onEscape: () => {
      if (busy === null) onClose();
    },
  });

  const offersQuery = useQuery<readonly CancelOffer[]>(
    {
      queryKey: ['account', 'cancel-offers'],
      enabled: open,
      staleTime: 0,
      queryFn: async () => {
        const res = await fetchCancelOffers();
        if (!res.ok || !res.data) return [];
        return res.data.offers;
      },
    },
    runtime.queryClient,
  );
  const offers: readonly CancelOffer[] =
    open && !offersQuery.isFetching ? (offersQuery.data ?? []) : [];

  useEffect(() => {
    if (!open) return;
    setReason(null);
    setNote('');
    setError(null);
    setKept(false);
    panelRef.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
  }, [open]);

  useEffect(() => {
    if (kept) doneRef.current?.focus();
    else if (error) errorRef.current?.focus();
  }, [kept, error]);

  if (!open) return null;

  const submit = async (offer: CancelOffer | '') => {
    if (!reason || busy) return;
    const submittingPanel = panelRef.current;
    setBusy(offer === '' ? 'cancel' : offer);
    setError(null);
    const res = await postCancelIntent({ reason, note: note.trim(), offer });
    setBusy(null);
    if (!openRef.current || panelRef.current !== submittingPanel) return;
    if (offer === 'discount') {
      if (res.ok && res.data?.offer_applied) {
        setKept(true);
        onKept?.();
        return;
      }
      setError(
        (!res.ok && res.error) ||
          'The discount could not be applied just now. Nothing about your plan changed.',
      );
      return;
    }
    // The intent is feedback; a failed write must not stand between a member
    // and the portal they asked for.
    onContinueToPortal();
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-busy={busy !== null}
      data-testid="cancel-plan-dialog"
      className="fixed inset-0 z-[var(--z-modal,100)] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm motion-safe:animate-fade-in"
    >
      <div
        className={cn(
          'w-full min-w-0 max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border border-border-overlay bg-overlay p-0 shadow-theme-xl [overflow-wrap:anywhere] animate-scale-in',
          RADIUS_SHELL,
        )}
      >
        {kept ? (
          <>
            <DialogHeader id={titleId} title={`Your ${planName} plan stays, at the discount`} />
            <Admonition
              flush
              type="success"
              role="status"
              className="-mt-px border-t-0"
              description="The discount applies from your next invoice. Thanks for sticking around."
            />
            <DialogFooter>
              <button
                tabIndex={0}
                ref={doneRef}
                type="button"
                className="rounded-[var(--studio-control,6px)] pointer-coarse:min-h-11 bg-accent px-3 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] shadow-theme-xs transition-all hover:opacity-95 active:scale-[0.98] touch-manipulation"
                onClick={onClose}
              >
                Done
              </button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader
              id={titleId}
              title={`Before you cancel ${planName}`}
              description="One question, then the billing portal takes you the rest of the way."
            />
            <DialogSection className="space-y-3.5">
              <fieldset className="min-w-0" disabled={busy !== null}>
                <legend className="text-xs font-semibold text-ink">What is the main reason?</legend>
                <RadioGroupStacked
                  name="cancel-reason"
                  value={reason ?? ''}
                  onValueChange={(next) => setReason(next as CancelReason)}
                  disabled={busy !== null}
                  className="mt-2"
                >
                  {REASONS.map((option) => (
                    <RadioGroupStackedItem
                      key={option.value}
                      value={option.value}
                      label={option.label}
                      className="px-3 py-2"
                    />
                  ))}
                </RadioGroupStacked>
              </fieldset>
              <div>
                <label htmlFor={noteId} className="block text-xs font-semibold text-ink">
                  Anything we should fix? <span className="font-normal text-ink3">(optional)</span>
                </label>
                <textarea
                  id={noteId}
                  disabled={busy !== null}
                  value={note}
                  maxLength={500}
                  rows={2}
                  onChange={(event) => setNote(event.target.value)}
                  className="mt-1.5 w-full rounded-[var(--studio-control,6px)] border border-border-control bg-field px-2.5 py-1.5 text-xs text-ink transition-colors focus:border-border-brand focus:outline-none focus:ring-1 focus:ring-brand-500/30"
                />
              </div>
              {error ? (
                <p
                  ref={errorRef}
                  tabIndex={-1}
                  role="alert"
                  className="rounded-[var(--radius)] border border-warn/40 bg-warnbg px-3 py-2 text-xs text-warn focus-visible:outline-accent"
                >
                  {error}
                </p>
              ) : null}
            </DialogSection>
            <DialogFooter className="flex-wrap">
              <button
                tabIndex={0}
                type="button"
                className="rounded-[var(--studio-control,6px)] pointer-coarse:min-h-11 border border-edge bg-panel px-2.5 py-1.5 text-xs font-semibold text-ink2 shadow-theme-xs transition-colors hover:bg-panel2 hover:text-ink active:scale-[0.98] disabled:opacity-50 touch-manipulation"
                onClick={onClose}
                disabled={busy !== null}
              >
                Never mind
              </button>
              {offers.includes('discount') ? (
                <button
                  tabIndex={0}
                  type="button"
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[var(--studio-control,6px)] pointer-coarse:min-h-11 bg-accent px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] shadow-theme-xs transition-all hover:opacity-95 active:scale-[0.98] disabled:opacity-50 touch-manipulation',
                  )}
                  disabled={!reason || busy !== null}
                  onClick={() => void submit('discount')}
                >
                  {busy === 'discount' ? (
                    <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  {`Keep ${planName} at a discount`}
                </button>
              ) : null}
              {offers.includes('switch_yearly') ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-[var(--studio-control,6px)] pointer-coarse:min-h-11 border border-accent/50 bg-accent/8 px-2.5 py-1.5 text-xs font-semibold text-ink shadow-theme-xs transition-colors hover:bg-accent/15 active:scale-[0.98] disabled:opacity-50 touch-manipulation"
                  disabled={!reason || busy !== null}
                  onClick={() => void submit('switch_yearly')}
                >
                  {busy === 'switch_yearly' ? (
                    <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  Review yearly option in portal
                </button>
              ) : null}
              <button
                tabIndex={0}
                type="button"
                className="inline-flex items-center gap-1.5 rounded-[var(--studio-control,6px)] pointer-coarse:min-h-11 border border-edge bg-panel px-2.5 py-1.5 text-xs font-semibold text-ink3 shadow-theme-xs transition-colors hover:border-warn/40 hover:bg-panel2 hover:text-ink active:scale-[0.98] disabled:opacity-50 touch-manipulation"
                disabled={!reason || busy !== null}
                onClick={() => void submit('')}
              >
                {busy === 'cancel' ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null}
                Continue to cancel
              </button>
            </DialogFooter>
          </>
        )}
      </div>
    </div>
  );
}
