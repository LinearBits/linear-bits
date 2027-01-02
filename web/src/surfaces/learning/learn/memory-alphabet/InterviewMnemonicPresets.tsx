import { useState } from 'react';
import { SparklesIcon } from 'lucide-react';

export interface InterviewMnemonicPreset {
  readonly id: string;
  readonly label: string;
  readonly spellText: string;
  readonly cue: string;
}

export const INTERVIEW_MNEMONIC_PRESETS: readonly InterviewMnemonicPreset[] = [
  {
    id: 'solid',
    label: 'SOLID',
    spellText: 'SOLID',
    cue: 'Single Responsibility · Open/Closed · Liskov · Interface Segregation · Dependency Inversion',
  },
  {
    id: 'acid',
    label: 'ACID',
    spellText: 'ACID',
    cue: 'Atomicity · Consistency · Isolation · Durability (RDBMS transaction guarantees)',
  },
  {
    id: 'cap',
    label: 'CAP',
    spellText: 'CAP',
    cue: 'Consistency · Availability · Partition Tolerance (pick C or A when P strikes)',
  },
  {
    id: 'http-codes',
    label: 'HTTP 429',
    spellText: '200 302 401 429 503',
    cue: '200 OK · 302 Redirect · 401 Auth · 429 Rate Limit · 503 Service Unavailable',
  },
  {
    id: 'osi-7',
    label: 'OSI 7',
    spellText: 'PDNTSPA',
    cue: 'Physical · Data Link · Network · Transport · Session · Presentation · Application',
  },
  {
    id: 'bigo',
    label: 'Big-O Order',
    spellText: '1 L N N2',
    cue: 'O(1) < O(log n) < O(n) < O(n log n) < O(n²) < O(2^n) complexity ladder',
  },
];

export function InterviewMnemonicPresets({
  onSelectPreset,
}: {
  onSelectPreset: (spellText: string) => void;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = INTERVIEW_MNEMONIC_PRESETS.find((preset) => preset.id === activeId);

  return (
    <div
      className="mb-3 rounded-lg border border-edge bg-panel px-3.5 py-2.5 text-xs"
      data-testid="interview-mnemonic-presets"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
          <SparklesIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
          CS Interview Mnemonics:
        </span>
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="CS interview mnemonic presets"
        >
          {INTERVIEW_MNEMONIC_PRESETS.map((preset) => {
            const selected = preset.id === activeId;
            return (
              <button
                tabIndex={0}
                key={preset.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setActiveId(preset.id);
                  onSelectPreset(preset.spellText);
                }}
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors active:scale-[0.98] ${
                  selected
                    ? 'border-accent bg-accent-bg text-accent'
                    : 'border-edge bg-panel2 text-ink2 hover:border-accent/50 hover:text-ink'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
      {active ? (
        <p className="mt-2 border-t border-edge/60 pt-1.5 text-xs text-ink2">
          <span className="font-mono font-semibold text-accent">{active.spellText}</span> —{' '}
          {active.cue}
        </p>
      ) : null}
    </div>
  );
}
