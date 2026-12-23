import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { CheckIcon, Loader2Icon, TagIcon, XIcon } from 'lucide-react';
import type { BillingInterval } from '@linearbits/shared/billing/types';
import { cn } from '@/lib/utils/cn';
import { formatAmount } from '../catalog/pricingCatalog';
import { promoAppliesTo, promoIntervalsPhrase, promoSummary } from './promoCode';
import type { PromoCodeController } from './usePromoCode';
import './promoCodeField.css';

/**
 * "Have a promo code?" — a collapsed disclosure under the plan cards. Apply
 * previews the code against the plan and cycle on screen; an accepted code
 * becomes a chip that states the trial terms in full (card required, $0
 * today, the renewal date), and the plan CTA switches to "Start free month".
 */
export function PromoCodeField({
  promo,
  planId,
  interval,
  currency = 'usd',
  quietUntilUsed = false,
  className,
}: {
  promo: PromoCodeController;
  /** The paid plan the surface sells. */
  planId: string;
  /** The cycle on screen; a code limited to other cycles says so. */
  interval: BillingInterval;
  currency?: string | undefined;
  /** Landing bands render nothing until a link parked a code. */
  quietUntilUsed?: boolean;
  className?: string;
}) {
  const formId = useId();
  const inputId = useId();
  const messageId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const { state } = promo;
  const stateCode = state.status === 'checking' || state.status === 'invalid' ? state.code : '';

  // A parked code applied on its own fills the box, so a refusal shows what was tried.
  useEffect(() => {
    if (stateCode) setDraft((current) => current || stateCode);
  }, [stateCode]);

  if (quietUntilUsed && state.status === 'idle' && !open) return null;

  if (state.status === 'applied') {
    const applies = promoAppliesTo(state.promo, planId, interval);
    return (
      <div className={cn('promo-field', className)} data-state="applied">
        <div className="promo-field__chip" role="status" data-testid="promo-applied">
          <CheckIcon className="promo-field__chip-icon" aria-hidden="true" />
          <span className="promo-field__chip-text">
            {promoSummary(state.promo, formatAmount(0, currency))}
          </span>
          <button
            tabIndex={0}
            type="button"
            className="promo-field__remove"
            aria-label={`Remove promo code ${state.promo.code}`}
            onClick={() => {
              promo.clear();
              setDraft('');
              setOpen(true);
              requestAnimationFrame(() => inputRef.current?.focus());
            }}
          >
            <XIcon aria-hidden="true" />
          </button>
        </div>
        {state.promo.description ? (
          <p className="promo-field__note">{state.promo.description}</p>
        ) : null}
        {!applies ? (
          <p className="promo-field__note" data-testid="promo-not-this-cycle">
            {state.promo.intervals.length
              ? `${state.promo.code} works on ${promoIntervalsPhrase(state.promo)} billing — switch cycle to use it.`
              : `${state.promo.code} does not apply to this plan.`}
          </p>
        ) : null}
      </div>
    );
  }

  const checking = state.status === 'checking';
  const invalid = state.status === 'invalid' ? state : null;
  const expanded = open || state.status !== 'idle';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (checking) return;
    const value = draft.trim();
    if (!value) {
      inputRef.current?.focus();
      return;
    }
    promo.apply(value);
  };

  return (
    <div className={cn('promo-field', className)} data-state={state.status}>
      {!expanded ? (
        <button
          tabIndex={0}
          type="button"
          ref={toggleRef}
          className="promo-field__toggle"
          aria-expanded="false"
          aria-controls={formId}
          onClick={() => {
            setOpen(true);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
        >
          <TagIcon aria-hidden="true" />
          Have a promo code?
        </button>
      ) : (
        <form id={formId} className="promo-field__form" onSubmit={submit} noValidate>
          <label htmlFor={inputId} className="promo-field__label">
            Promo code
          </label>
          <div className="promo-field__row">
            <input
              ref={inputRef}
              id={inputId}
              className="promo-field__input"
              name="promo_code"
              value={draft}
              onChange={(event) => setDraft(event.target.value.toUpperCase())}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={32}
              enterKeyHint="done"
              placeholder="Enter promo code"
              onKeyDown={(e) => {
                if (e.key !== 'Escape') return;
                if (draft) {
                  e.preventDefault();
                  e.stopPropagation();
                  setDraft('');
                } else if (state.status === 'idle') {
                  e.preventDefault();
                  e.stopPropagation();
                  setOpen(false);
                  if (!quietUntilUsed) requestAnimationFrame(() => toggleRef.current?.focus());
                }
              }}
              aria-invalid={invalid ? 'true' : undefined}
              aria-describedby={invalid ? messageId : undefined}
            />
            <button
              tabIndex={checking ? -1 : 0}
              type="submit"
              className="promo-field__apply"
              disabled={checking}
              aria-busy={checking}
            >
              {checking ? <Loader2Icon className="promo-field__spin" aria-hidden="true" /> : null}
              <span>{checking ? 'Checking…' : 'Apply'}</span>
            </button>
          </div>
          {invalid ? (
            <p id={messageId} className="promo-field__error" role="alert">
              {invalid.message}
            </p>
          ) : null}
        </form>
      )}
    </div>
  );
}
