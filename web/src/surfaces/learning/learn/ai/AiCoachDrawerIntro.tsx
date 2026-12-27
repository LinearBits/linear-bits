import { useId, useState } from 'react';
import type { AiCoachContextKind, AiCoachStatusResponse } from '@/platform/api/aiCoachChatApi';
import { connectorPromptAreas } from './prompts/connectorPrompts';

/** Enough to show what each area can do without pushing the others off the screen. */
const PROMPTS_PER_AREA = 2;

/** What an empty conversation shows: where to start, and what still needs setting up. */
export function AiCoachDrawerIntro({
  status,
  contextKind,
  onOpenSettings,
  onOpenPrompts,
  onSend,
}: {
  status: AiCoachStatusResponse | null;
  /** Where the person is, so prompts for that area come first. */
  contextKind: AiCoachContextKind;
  onOpenSettings: () => void;
  onOpenPrompts: () => void;
  onSend: (text: string) => void;
}) {
  const promptsId = useId();
  const [showAll, setShowAll] = useState(false);
  const areas = connectorPromptAreas(status?.prompts ?? [], contextKind);
  const hidden = areas.reduce(
    (total, area) => total + Math.max(0, area.prompts.length - PROMPTS_PER_AREA),
    0,
  );
  return (
    <div className="space-y-3 py-4">
      <div className="space-y-1">
        <p className="text-sm font-medium text-ink">Ask anything across LinearBits</p>
        <p className="text-xs text-ink3">
          Uses your configured LLM and inner MCP tools. Read-only lookups run automatically; writes
          and external servers always ask first.
        </p>
      </div>
      {!status?.provider.configured ? (
        <div className="rounded-lg border border-warn/40 bg-warn/10 p-3 text-xs text-ink">
          No LLM provider is configured yet.{' '}
          <button
            tabIndex={0}
            type="button"
            onClick={onOpenSettings}
            className="font-semibold underline underline-offset-2"
          >
            Open Settings → AI Providers
          </button>
        </div>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        onClick={onOpenPrompts}
        aria-haspopup="dialog"
        className="flex w-full flex-col gap-0.5 rounded-lg border border-edge bg-panel2/50 px-3 py-2.5 text-start transition hover:border-accent/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
      >
        <span className="text-[13px] font-medium text-ink">Start from a prompt</span>
        <span className="text-[12px] text-ink2">
          Quizzes, hints, code review, mock interviews and study plans. Fill in the topic, then send
          it when you are ready.
        </span>
      </button>
      {areas.length > 0 ? (
        <section aria-labelledby={`${promptsId}-title`} className="space-y-2">
          <div>
            <p id={`${promptsId}-title`} className="text-[13px] font-medium text-ink">
              Prompts that use your data
            </p>
            <p className="text-[12px] text-ink2">These send right away.</p>
          </div>
          <div id={promptsId} className="space-y-2">
            {areas.map((area) => (
              <div
                key={area.id}
                role="group"
                aria-labelledby={`${promptsId}-${area.id}`}
                className="space-y-1"
              >
                <p id={`${promptsId}-${area.id}`} className="text-[12px] text-ink3">
                  {area.label}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(showAll ? area.prompts : area.prompts.slice(0, PROMPTS_PER_AREA)).map((pr) => (
                    <button
                      key={`${pr.source}:${pr.name}`}
                      tabIndex={0}
                      type="button"
                      onClick={() =>
                        onSend(`Use the MCP prompt "${pr.name}" to help me: ${pr.description}`)
                      }
                      className="rounded-full border border-edge bg-panel2/60 px-2.5 py-1 text-start text-[12px] text-ink2 transition hover:border-accent/50 hover:text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                    >
                      {pr.title || pr.name}
                      {area.id === 'external' ? ` (${pr.serverName})` : null}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {hidden > 0 ? (
            <button
              tabIndex={0}
              type="button"
              aria-expanded={showAll}
              aria-controls={promptsId}
              onClick={() => setShowAll((shown) => !shown)}
              className="rounded text-[12px] font-medium text-accent underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
            >
              {showAll ? 'Fewer prompts' : `More prompts (${hidden})`}
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
