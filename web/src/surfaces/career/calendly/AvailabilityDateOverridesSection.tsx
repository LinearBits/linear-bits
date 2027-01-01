import { PlusIcon } from 'lucide-react';
import { Button } from '@linearbits/shared/ui/formControls';
import type { CalendlyOverride } from '@/platform/api/calendlyApi';
import { CalBar, CalCard, Field, Select, TextInput, dateInputOffset } from './calendlyUi';
import { AvailabilityOverrideList } from './AvailabilityOverrideList';
import { daysUntilNextMonday } from './availabilityScheduleModel';

interface AvailabilityDateOverridesSectionProps {
  overrides: CalendlyOverride[];
  canWrite: boolean;
  mutating: boolean;
  isMutatingRef: () => boolean;
  ovDate: string;
  ovBlocked: boolean;
  ovStart: string;
  ovEnd: string;
  ovSaving: boolean;
  ovError: string | null;
  ovStatus: string | null;
  setOvDate: (value: string) => void;
  setOvBlocked: (value: boolean) => void;
  setOvStart: (value: string) => void;
  setOvEnd: (value: string) => void;
  clearFeedback: () => void;
  onAdd: () => void;
  onRemove: (override: CalendlyOverride) => void;
}

const QUICK_DATES = [
  { label: 'Tomorrow', offset: () => 1 },
  { label: 'In 3 days', offset: () => 3 },
  { label: 'Next Monday', offset: daysUntilNextMonday },
];

export function AvailabilityDateOverridesSection({
  overrides,
  canWrite,
  mutating,
  isMutatingRef,
  ovDate,
  ovBlocked,
  ovStart,
  ovEnd,
  ovSaving,
  ovError,
  ovStatus,
  setOvDate,
  setOvBlocked,
  setOvStart,
  setOvEnd,
  clearFeedback,
  onAdd,
  onRemove,
}: AvailabilityDateOverridesSectionProps) {
  return (
    <section aria-label="Date overrides" className="flex flex-col gap-2">
      <CalBar title="Date overrides" meta="Block a date or set special hours for it." />
      <CalCard className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink3">
          <span className="font-medium text-ink2">Quick dates:</span>
          {QUICK_DATES.map((chip) => (
            <button
              tabIndex={0}
              key={chip.label}
              type="button"
              onClick={() => {
                setOvDate(dateInputOffset(chip.offset()));
                clearFeedback();
              }}
              className="rounded-md border border-edge bg-panel2 px-2 py-0.5 text-[0.6875rem] font-medium text-ink2 transition hover:border-accent hover:text-ink"
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <Field label="Date">
            <TextInput
              type="date"
              value={ovDate}
              min={dateInputOffset(0)}
              onChange={(e) => {
                if (isMutatingRef()) return;
                setOvDate(e.target.value);
                clearFeedback();
              }}
              disabled={mutating}
              className="w-40"
            />
          </Field>
          <Field label="Type">
            <Select
              id="availability-override-type"
              name="override-type"
              value={ovBlocked ? 'blocked' : 'custom'}
              onChange={(e) => {
                if (isMutatingRef()) return;
                setOvBlocked(e.target.value === 'blocked');
                clearFeedback();
              }}
              disabled={mutating}
            >
              <option value="blocked">Block the day</option>
              <option value="custom">Custom hours</option>
            </Select>
          </Field>
          {!ovBlocked ? (
            <>
              <Field label="From">
                <TextInput
                  type="time"
                  value={ovStart}
                  onChange={(e) => {
                    if (isMutatingRef()) return;
                    setOvStart(e.target.value);
                    clearFeedback();
                  }}
                  disabled={mutating}
                  className="w-28"
                />
              </Field>
              <Field label="To">
                <TextInput
                  type="time"
                  value={ovEnd}
                  onChange={(e) => {
                    if (isMutatingRef()) return;
                    setOvEnd(e.target.value);
                    clearFeedback();
                  }}
                  disabled={mutating}
                  className="w-28"
                />
              </Field>
            </>
          ) : null}
          <Button
            variant="ghost"
            size="md"
            onClick={onAdd}
            loading={ovSaving}
            disabled={!canWrite || mutating}
          >
            {!ovSaving ? <PlusIcon className="h-3.5 w-3.5" /> : null} Add
          </Button>
        </div>
        {ovError ? (
          <p role="alert" className="text-sm text-bad">
            {ovError}
          </p>
        ) : ovStatus ? (
          <p role="status" className="text-sm text-good">
            {ovStatus}
          </p>
        ) : null}

        <AvailabilityOverrideList
          overrides={overrides}
          canWrite={canWrite}
          mutating={mutating}
          onRemove={onRemove}
        />
      </CalCard>
    </section>
  );
}
