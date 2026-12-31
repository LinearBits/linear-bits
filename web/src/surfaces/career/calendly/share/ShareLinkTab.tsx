import { useId, useState } from 'react';
import { ExternalLinkIcon, SlidersIcon } from 'lucide-react';
import { LivePreviewBlock, SyntaxClauseChip } from '@linearbits/design/ui/DialogStudio';
import { Btn, Field, INPUT_CLS, TextInput } from '@linearbits/design/ui/formControls';
import { cn } from '@linearbits/design/ui/cn';
import { Button } from '@linearbits/shared/ui/formControls';
import { ShareCopyButton } from './ShareCopyButton';

export function ShareLinkTab({
  bookingUrl,
  guestName,
  guestEmail,
  onGuestName,
  onGuestEmail,
}: {
  readonly bookingUrl: string;
  readonly guestName: string;
  readonly guestEmail: string;
  readonly onGuestName: (value: string) => void;
  readonly onGuestEmail: (value: string) => void;
}) {
  const urlId = useId();
  const [prefill, setPrefill] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={urlId} className="text-[13px] font-medium text-ink">
            Booking link
          </label>
          <Btn
            variant="quiet"
            size="xs"
            aria-expanded={prefill}
            icon={<SlidersIcon aria-hidden="true" className="size-3.5" />}
            onClick={() => setPrefill((open) => !open)}
          >
            {prefill ? 'Hide prefill options' : 'Add prefill info'}
          </Btn>
        </div>
        <LivePreviewBlock
          label="Booking link"
          lockedHint={
            guestName || guestEmail
              ? 'Prefilled live link — edit fields below'
              : 'Live booking link'
          }
          copyText={bookingUrl}
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              id={urlId}
              aria-label="Booking link"
              type="text"
              readOnly
              value={bookingUrl}
              className={cn(INPUT_CLS, 'min-w-0 flex-1 select-all font-mono text-[12px]')}
            />
            <ShareCopyButton primary text={bookingUrl} label="Copy link" />
          </div>
        </LivePreviewBlock>
      </div>

      {prefill ? (
        <fieldset className="m-0 min-w-0 rounded-[var(--radius)] border border-edge bg-panel2 p-3">
          <legend className="float-start mb-2 w-full p-0 text-[13px] font-semibold text-ink">
            Prefill the guest’s details
          </legend>
          <div className="clear-both grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Guest name" afterLabel={<SyntaxClauseChip>?name=</SyntaxClauseChip>}>
              <TextInput
                value={guestName}
                onChange={(event) => onGuestName(event.target.value)}
                placeholder="Alex Chen"
              />
            </Field>
            <Field
              label="Guest email"
              afterLabel={<SyntaxClauseChip>&amp;email=</SyntaxClauseChip>}
            >
              <TextInput
                type="email"
                value={guestEmail}
                onChange={(event) => onGuestEmail(event.target.value)}
                placeholder="alex@example.com"
              />
            </Field>
          </div>
          <p className="m-0 mt-2 text-[12px] text-ink3">
            These go into the link and the email invite, so the guest does not type them again.
          </p>
        </fieldset>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-edge p-3">
        <div className="min-w-0">
          <p className="m-0 text-[13px] font-semibold text-ink">Test your booking page</p>
          <p className="m-0 text-[12px] text-ink3">See what guests see before you send it.</p>
        </div>
        <Button variant="ghost" size="sm" asChild>
          <a href={bookingUrl} target="_blank" rel="noreferrer" className="gap-1.5">
            <ExternalLinkIcon aria-hidden className="h-3.5 w-3.5" /> Open preview
          </a>
        </Button>
      </div>
    </div>
  );
}
