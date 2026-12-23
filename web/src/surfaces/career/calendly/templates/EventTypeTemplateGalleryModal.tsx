import { useId, useRef, useState } from 'react';
import {
  BriefcaseIcon,
  CheckIcon,
  ClockIcon,
  CompassIcon,
  LayersIcon,
  MessagesSquareIcon,
  SparklesIcon,
  UsersIcon,
  XIcon,
  ZapIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { Button } from '@/components/shared/formControls';
import {
  EVENT_TYPE_TEMPLATES,
  type EventTypeTemplate,
  type TemplateCategory,
} from './eventTypeTemplates';
import { InterviewBadge } from '../calendlyUi';

const CATEGORIES: ReadonlyArray<{ id: TemplateCategory; label: string }> = [
  { id: 'all', label: 'All templates' },
  { id: 'technical', label: 'Technical coding' },
  { id: 'system-design', label: 'System design' },
  { id: 'culture', label: 'Culture & Behavioral' },
  { id: 'mentorship', label: 'Mentorship' },
  { id: 'quick-sync', label: 'Quick sync' },
];

function getCategoryIcon(cat: TemplateCategory) {
  switch (cat) {
    case 'technical':
      return <LayersIcon className="h-3.5 w-3.5" />;
    case 'system-design':
      return <CompassIcon className="h-3.5 w-3.5" />;
    case 'culture':
      return <UsersIcon className="h-3.5 w-3.5" />;
    case 'mentorship':
      return <BriefcaseIcon className="h-3.5 w-3.5" />;
    case 'quick-sync':
      return <ZapIcon className="h-3.5 w-3.5" />;
    default:
      return <SparklesIcon className="h-3.5 w-3.5" />;
  }
}

export function EventTypeTemplateGalleryModal({
  open,
  onClose,
  onSelectTemplate,
  onStartBlank,
}: {
  open: boolean;
  onClose: () => void;
  onSelectTemplate: (template: EventTypeTemplate) => void;
  onStartBlank: () => void;
}) {
  const [activeCategory, setActiveCategory] = useState<TemplateCategory>('all');
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useFocusTrap(open, panelRef, { onEscape: onClose });

  if (!open) return null;

  const filtered =
    activeCategory === 'all'
      ? EVENT_TYPE_TEMPLATES
      : EVENT_TYPE_TEMPLATES.filter((t) => t.category === activeCategory);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Surface */}
      <div
        ref={panelRef}
        className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-edge bg-panel shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-edge px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accentbg studio-accent-ink">
              <SparklesIcon className="h-5 w-5" />
            </span>
            <div>
              <h2 id={titleId} className="text-base font-semibold text-ink sm:text-lg">
                Choose an Event Type Template
              </h2>
              <p id={descId} className="text-xs text-ink3">
                Pre-configured with industry-proven interview rubrics, durations, and buffer rules.
              </p>
            </div>
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-ink3 transition hover:bg-panel2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Category Pills Bar */}
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-edge bg-bg/50 px-5 py-2.5 sm:px-6">
          {CATEGORIES.map((cat) => (
            <button
              tabIndex={0}
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition',
                activeCategory === cat.id
                  ? 'bg-accent text-[var(--accent-contrast)] shadow-theme-sm'
                  : 'bg-panel2 text-ink2 hover:bg-edge hover:text-ink',
              )}
            >
              {getCategoryIcon(cat.id)}
              {cat.label}
            </button>
          ))}
        </div>

        {/* Templates Grid */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filtered.map((template) => {
              const isInterview = template.kind === 'interview';
              return (
                <div
                  key={template.id}
                  className="group relative flex flex-col justify-between rounded-xl border border-edge bg-bg p-4.5 transition hover:border-accent hover:shadow-theme-sm"
                >
                  <div>
                    {/* Top Row: Icon + Badges */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="grid size-8 shrink-0 place-items-center rounded-lg"
                          style={{
                            backgroundColor: `${template.color}20`,
                            color: template.color,
                          }}
                        >
                          {isInterview ? (
                            <MessagesSquareIcon className="h-4 w-4" />
                          ) : (
                            <ClockIcon className="h-4 w-4" />
                          )}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-ink">{template.title}</span>
                            {isInterview ? <InterviewBadge label="Studio Room" /> : null}
                          </div>
                          <span className="text-[0.6875rem] text-ink3">{template.headline}</span>
                        </div>
                      </div>
                    </div>

                    {/* Metadata Badges */}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md border border-edge bg-panel px-2 py-0.5 text-[0.6875rem] font-medium tabular-nums text-ink2">
                        ⏱️ {template.durationMinutes} min
                      </span>
                      {template.bufferAfterMin > 0 ? (
                        <span className="rounded-md border border-edge bg-panel px-2 py-0.5 text-[0.6875rem] font-medium text-ink3">
                          +{template.bufferAfterMin}m buffer
                        </span>
                      ) : null}
                      <span className="rounded-md border border-edge bg-panel px-2 py-0.5 text-[0.6875rem] font-medium text-ink3">
                        {template.maxAdvanceDays}d window
                      </span>
                    </div>

                    {/* Description */}
                    <p className="mt-2.5 text-xs leading-relaxed text-ink2 line-clamp-3">
                      {template.description}
                    </p>

                    {/* Features list */}
                    {template.features.length > 0 ? (
                      <ul className="mt-3 space-y-1 border-t border-edge/60 pt-2.5 text-[0.6875rem] text-ink3">
                        {template.features.slice(0, 3).map((feat, idx) => (
                          <li key={idx} className="flex items-center gap-1.5">
                            <CheckIcon className="h-3 w-3 shrink-0 text-accent" />
                            <span className="truncate">{feat}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>

                  {/* Action Button */}
                  <div className="mt-4 pt-2">
                    <Button
                      variant={isInterview ? 'primary' : 'quiet'}
                      size="sm"
                      className="w-full justify-center text-xs font-semibold"
                      onClick={() => onSelectTemplate(template)}
                    >
                      Use this template
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-edge bg-bg px-5 py-3 sm:px-6">
          <p className="text-xs text-ink3">
            Prefer a blank form? You can customize all settings from scratch.
          </p>
          <div className="flex items-center gap-2">
            <Button variant="quiet" size="sm" onClick={onStartBlank}>
              Start from scratch
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
