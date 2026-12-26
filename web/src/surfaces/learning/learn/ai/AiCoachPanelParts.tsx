import { BotIcon, BrainCircuitIcon } from 'lucide-react';
import type { Item } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { openAiCoachDrawer } from '@/store/study/aiCoachDrawerStore';
import { SavedGuidance } from './SavedGuidance';
import type { AiCoachContext } from './aiCoachActions';

export function AiCoachOffBanner({
  item,
  compact,
  className,
  disabled,
  quotaErrored,
  needsSignIn,
  savedAccountId,
  accountScope,
  historyRefresh,
  onEnable,
  onRetryQuota,
}: {
  item: Item;
  compact: boolean;
  className?: string | undefined;
  disabled: boolean;
  quotaErrored: boolean;
  needsSignIn: boolean;
  savedAccountId: string | null;
  accountScope: string;
  historyRefresh: number;
  onEnable: () => void;
  onRetryQuota: () => void;
}) {
  return (
    <section className={cn('ai-coach ai-coach--off', compact && 'ai-coach--compact', className)}>
      <div className="ai-coach__off-icon" aria-hidden="true">
        <BrainCircuitIcon />
      </div>
      <div className="ai-coach__off-copy">
        <strong>AI Coach is off</strong>
        <span>
          Optional cloud help grounded in published course content. Your code, notes, and
          reflections are never sent. Saved answers remain until you delete them below.
        </span>
      </div>
      <button
        tabIndex={disabled ? -1 : 0}
        type="button"
        className="ai-coach__enable"
        disabled={disabled}
        onClick={onEnable}
      >
        Enable
      </button>
      {quotaErrored ? (
        <button tabIndex={0} type="button" onClick={onRetryQuota}>
          Retry availability
        </button>
      ) : null}
      {!needsSignIn && savedAccountId ? (
        <SavedGuidance
          key={`${accountScope}:${item.id}:${item.contentVersion}`}
          accountId={savedAccountId}
          item={item}
          refreshKey={historyRefresh}
        />
      ) : null}
    </section>
  );
}

export function AiCoachMcpToolsToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label
      className="mt-2 flex items-start gap-2 rounded border border-edge/60 bg-panel2/40 px-2.5 py-2 text-2xs text-ink2"
      data-testid="ai-coach-mcp-tools-toggle"
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 accent-amber-600"
      />
      <span>
        <strong className="inline-flex items-center gap-1 font-medium text-ink">
          <BotIcon className="size-3.5" aria-hidden="true" />
          Use LinearBits &amp; connected MCP tools
        </strong>
        <span className="block text-ink3">
          Read-only lookups run automatically; write actions ask for confirmation first.
        </span>
      </span>
    </label>
  );
}

export function openLearnItemCoachChat(item: Item, context: AiCoachContext, learnerNote: string) {
  openAiCoachDrawer({
    context: {
      contextKind: 'learn',
      contextItemId: item.id,
      contextMeta: { title: item.title, context },
      label: item.title,
    },
    freshThread: true,
    ...(learnerNote.trim() ? { prompt: learnerNote.trim() } : {}),
  });
}
