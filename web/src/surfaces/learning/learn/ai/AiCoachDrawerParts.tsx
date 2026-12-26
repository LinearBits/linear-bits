import { BotIcon, PlusIcon, SettingsIcon, WrenchIcon, XIcon } from 'lucide-react';
import type { AiCoachContextKind, AiCoachStatusResponse } from '@/platform/api/aiCoachChatApi';

export function AiCoachDrawerHeader({
  contextKind,
  providerLabel,
  status,
  signedIn,
  onOpenSettings,
  onOpenMcpHub,
  onNewThread,
  onClose,
}: {
  contextKind: AiCoachContextKind;
  providerLabel: string;
  status: AiCoachStatusResponse | null;
  signedIn: boolean;
  onOpenSettings: () => void;
  onOpenMcpHub: () => void;
  onNewThread: () => void;
  onClose: () => void;
}) {
  return (
    <header className="flex items-center justify-between gap-2 border-b border-edge px-3.5 py-2.5">
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
          <BotIcon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <strong className="truncate text-sm font-semibold text-ink">AI Coach</strong>
            <span className="rounded bg-panel2 px-1.5 py-0.5 text-2xs uppercase tracking-wide text-ink3">
              {contextKind}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-2xs text-ink3">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 hover:text-ink"
              title="Configure LLM provider and AI Coach route"
            >
              <SettingsIcon className="size-3" aria-hidden="true" />
              <span className="max-w-[160px] truncate">{providerLabel}</span>
            </button>
            {status?.mcpAvailable ? (
              <button
                type="button"
                onClick={onOpenMcpHub}
                className="inline-flex items-center gap-1 hover:text-ink"
                title="Manage connected MCP servers"
              >
                <WrenchIcon className="size-3" aria-hidden="true" />
                <span>
                  {status.toolCount} tools
                  {status.externalServers?.length ? ` · ${status.externalServers.length} ext` : ''}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {signedIn ? (
          <button
            type="button"
            onClick={onNewThread}
            title="New conversation"
            aria-label="New conversation"
            className="rounded-md p-1.5 text-ink2 transition hover:bg-panel2 hover:text-ink"
          >
            <PlusIcon className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          title="Close (Esc)"
          aria-label="Close AI Coach"
          className="rounded-md p-1.5 text-ink2 transition hover:bg-panel2 hover:text-ink"
        >
          <XIcon className="size-4" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
