import { CheckIcon, LockIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useProCodeInsights } from './useProCodeInsights';

export type CodeInsightToolId =
  '3d_shape' | 'line_notes' | 'explain' | 'type_along' | 'concepts' | 'echoes' | 'patterns';

const INSIGHT_TOOLS: ReadonlyArray<{ id: CodeInsightToolId; label: string }> = [
  { id: '3d_shape', label: '3D Shape' },
  { id: 'line_notes', label: 'Line Notes' },
  { id: 'explain', label: 'Explain' },
  { id: 'type_along', label: 'Type-Along' },
  { id: 'concepts', label: 'Concepts' },
  { id: 'echoes', label: 'Code Echoes' },
  { id: 'patterns', label: 'Patterns' },
];

/**
 * The seven code insight tools backing the interactive study toolbar. They are
 * free on every plan (`premium_content`); the lock and the prompt only appear
 * if an operator takes that entitlement off Free.
 */
export function ProCodeInsightsBar({
  activeTool,
  onSelectTool,
  className,
}: {
  activeTool?: CodeInsightToolId;
  onSelectTool?: (tool: CodeInsightToolId) => void;
  className?: string;
}) {
  const { allowed, requestAccess } = useProCodeInsights();

  return (
    <div
      data-testid="pro-code-insights-bar"
      role="toolbar"
      aria-label="Code insights"
      className={cn(
        'flex flex-wrap items-center gap-1.5 rounded-xl border border-edge bg-panel2/60 p-2',
        className,
      )}
    >
      {INSIGHT_TOOLS.map((tool) => {
        const selected = activeTool === tool.id;
        return (
          <button
            tabIndex={0}
            key={tool.id}
            type="button"
            aria-pressed={selected}
            onClick={() => {
              if (!requestAccess()) return;
              onSelectTool?.(tool.id);
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[length:var(--fs-xs)] font-medium transition',
              selected
                ? 'border-accent bg-accent/15 text-ink'
                : 'border-edge bg-panel text-ink2 hover:border-ink3 hover:text-ink',
            )}
          >
            {allowed ? (
              <CheckIcon className="h-3 w-3 text-good" aria-hidden />
            ) : (
              <LockIcon className="h-3 w-3 text-ink3" aria-hidden />
            )}
            <span>{tool.label}</span>
          </button>
        );
      })}
    </div>
  );
}
