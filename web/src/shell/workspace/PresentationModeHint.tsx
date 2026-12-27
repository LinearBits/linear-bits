import { useState } from 'react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '../chromeUi';

export function PresentationModeHint() {
  const [dimmed, setDimmed] = useState(false);
  return (
    <div role="status" className="absolute bottom-3 left-1/2 -translate-x-1/2">
      <button
        tabIndex={0}
        type="button"
        onClick={() => setDimmed((d) => !d)}
        title={dimmed ? 'Show this hint' : 'Dim this hint'}
        aria-pressed={dimmed}
        className={cn(
          'presentation-mode-hint rounded-full border border-edge bg-[var(--surface-glass)] px-3 py-1.5 text-ink3 shadow-theme-lg ring-1 ring-accent/10 backdrop-blur-xl transition-opacity duration-200',
          dimmed ? 'opacity-25 hover:opacity-100' : 'opacity-90 hover:opacity-100',
          chromeText.sm,
        )}
      >
        Presentation mode · press{' '}
        <kbd className="rounded-md border border-edge bg-panel2 px-1.5 py-0.5 font-mono text-ink">
          Esc
        </kbd>{' '}
        or{' '}
        <kbd className="rounded-md border border-edge bg-panel2 px-1.5 py-0.5 font-mono text-ink">
          F
        </kbd>{' '}
        to exit
      </button>
    </div>
  );
}
