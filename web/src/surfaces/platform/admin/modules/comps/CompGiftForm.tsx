import { GiftIcon, Loader2Icon, SendIcon } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { InfoButton } from '@admin/shell/InfoPopover';
import { Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { ReasonPicks } from '@admin/shell/forms/ReasonPicks';
import { COMP_NOTES } from '@admin/shell/forms/readyReasons';
import { cn } from '@linearbits/shared/ui/cn';
import { COMP_DURATIONS, type CompDuration } from './compsApi';

export function CompGiftForm({
  email,
  duration,
  note,
  canSend,
  sending,
  onEmailChange,
  onDurationChange,
  onNoteChange,
  onSubmit,
}: {
  email: string;
  duration: CompDuration;
  note: string;
  canSend: boolean;
  sending: boolean;
  onEmailChange: (value: string) => void;
  onDurationChange: (value: CompDuration) => void;
  onNoteChange: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className={consoleChrome.metaLabel}>New gift</p>
        <InfoButton
          label="About giving free access"
          icon={GiftIcon}
          align="end"
          info={{
            title: 'Giving free access',
            summary:
              'An address that already has an account gets Pro now; any other address is emailed a claim link that works for 30 days.',
            points: [
              'Gifts stack: a gift on an account that already has free access extends its period.',
              'The note is quoted in the email the recipient gets.',
              'Confirming again after a lost response returns the first gift — no second period, ledger row or email.',
              'A new gift to the same address with new terms is a new gift and stacks.',
            ],
            note: 'Owner only, and audited. Revoke from the ledger ends access or disables the link.',
          }}
        />
      </div>
      <Field label="Email address">
        <input
          className={inputCls}
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="friend@example.com"
        />
      </Field>
      <fieldset className="space-y-1.5">
        <legend className={consoleChrome.metaLabel}>How long</legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-1">
          {COMP_DURATIONS.map((option) => (
            <label
              key={option.id}
              className={cn(
                // The radio is visually hidden, so the card carries its focus ring.
                'flex cursor-pointer flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
                duration === option.id
                  ? 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]'
                  : 'border-edge hover:bg-panel2',
              )}
            >
              <span className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="comp-duration"
                  className="sr-only"
                  aria-label={option.label}
                  checked={duration === option.id}
                  onChange={() => onDurationChange(option.id)}
                />
                <span className="text-xs font-semibold text-ink">{option.label}</span>
              </span>
              <span className="text-[10px] text-ink3">{option.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Personal note (optional)" hint="Quoted in the email they receive.">
        <textarea
          className={cn(inputCls, 'h-14 resize-none')}
          value={note}
          maxLength={500}
          onChange={(e) => onNoteChange(e.target.value)}
          placeholder="Thanks for the detailed bug report. Here is a month on us."
        />
      </Field>
      <ReasonPicks
        label="Ready notes"
        reasons={COMP_NOTES}
        value={note}
        maxLength={500}
        onPick={onNoteChange}
      />
      <button
        tabIndex={!canSend ? -1 : 0}
        type="button"
        className={primaryBtnCls}
        disabled={!canSend}
        onClick={onSubmit}
      >
        {sending ? (
          <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden="true" />
        ) : (
          <SendIcon className="h-3 w-3" />
        )}
        Give free access
      </button>
    </div>
  );
}
