import { countLabel } from '@/lib/utils/plural';
import { isImeComposing, chordHint } from '@/lib/utils/keyboard';
import type { RefObject } from 'react';
import {
  BookmarkPlusIcon,
  BotIcon,
  PlusIcon,
  SendIcon,
  SettingsIcon,
  SquareIcon,
  TextSearchIcon,
  WrenchIcon,
  XIcon,
} from 'lucide-react';
import { productModeForPathname } from '@/lib/navigation/productMode';
import type { AiCoachContextKind, AiCoachStatusResponse } from '@/platform/api/aiCoachChatApi';

export function defaultContextForPath(pathname: string): AiCoachContextKind {
  const mode = productModeForPathname(pathname);
  if (mode === 'jobs') return 'jobs';
  if (mode === 'erp') return 'erp';
  if (
    pathname.startsWith('/canvas') ||
    pathname.startsWith('/interview') ||
    pathname.startsWith('/collab') ||
    pathname.startsWith('/bookings')
  ) {
    return 'workspace';
  }
  if (
    pathname.startsWith('/learn') ||
    pathname.startsWith('/course') ||
    pathname.startsWith('/problem') ||
    pathname.startsWith('/dojo') ||
    pathname.startsWith('/articles')
  ) {
    return 'learn';
  }
  return 'general';
}

const PROMPT_BUTTON =
  'inline-flex min-h-7 items-center gap-1.5 rounded-md border border-edge bg-panel2/60 px-2 text-[12px] text-ink2 transition hover:border-accent/50 hover:text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent';

export function AiCoachDrawerComposer({
  enabled,
  onRetry,
  inputRef,
  draft,
  signedIn,
  sending,
  useMcpTools,
  onToggleMcpTools,
  onDraftChange,
  onSend,
  onStop,
  onOpenPrompts,
  onSavePrompt,
}: {
  enabled: boolean | undefined;
  onRetry: () => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  draft: string;
  signedIn: boolean;
  sending: boolean;
  useMcpTools: boolean;
  onToggleMcpTools: (next: boolean) => void;
  onDraftChange: (next: string) => void;
  onSend: () => void;
  onStop: () => void;
  onOpenPrompts: () => void;
  onSavePrompt: () => void;
}) {
  // A prompt from the library runs to a dozen lines; show enough of it to edit.
  const rows = Math.min(9, Math.max(2, draft.split('\n').length));
  return (
    <footer className="border-t border-edge bg-panel px-3 py-2.5">
      {signedIn && !enabled ? (
        <div role="status" className="flex items-center justify-between gap-3 text-xs text-ink2">
          {enabled === false
            ? 'AI Coach is currently unavailable.'
            : 'Checking AI Coach availability…'}
          <button tabIndex={0} type="button" onClick={onRetry} className="text-accent underline">
            Check again
          </button>
        </div>
      ) : signedIn ? (
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          <button
            tabIndex={0}
            type="button"
            onClick={onOpenPrompts}
            aria-haspopup="dialog"
            className={PROMPT_BUTTON}
          >
            <TextSearchIcon className="size-3.5" aria-hidden="true" />
            Prompts
          </button>
          {draft.trim() ? (
            <button
              tabIndex={0}
              type="button"
              onClick={onSavePrompt}
              aria-haspopup="dialog"
              className={PROMPT_BUTTON}
            >
              <BookmarkPlusIcon className="size-3.5" aria-hidden="true" />
              Save as prompt
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="mb-2 flex items-center justify-between gap-2 text-2xs">
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink2">
          <input
            type="checkbox"
            checked={useMcpTools}
            onChange={(e) => onToggleMcpTools(e.target.checked)}
            className="accent-accent"
          />
          <span>Use inner &amp; external MCP tools</span>
        </label>
        <span className="text-ink3">{chordHint('⌘J')} toggle</span>
      </div>
      <div className="flex items-end gap-2">
        <textarea
          ref={inputRef}
          rows={rows}
          aria-label="Message to AI Coach"
          value={draft}
          disabled={!signedIn || !enabled}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !isImeComposing(e)) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder={
            signedIn
              ? 'Ask about lessons, code, Jobs pipeline, ERP records, or MCP tools…'
              : 'Sign in to start chatting'
          }
          className="min-h-[42px] max-h-44 flex-1 resize-none rounded-lg border border-edge bg-panel2/60 px-3 py-2 text-xs text-ink placeholder:text-ink3 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent disabled:opacity-60"
        />
        {sending ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onStop}
            title="Stop streaming"
            aria-label="Stop streaming"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-edge bg-panel2 text-ink transition hover:text-rose-500"
          >
            <SquareIcon className="size-3.5" aria-hidden="true" />
          </button>
        ) : (
          <button
            tabIndex={0}
            type="button"
            disabled={!signedIn || !enabled || !draft.trim()}
            onClick={onSend}
            title="Send message"
            aria-label="Send message"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-contrast transition hover:brightness-105 disabled:opacity-40"
          >
            <SendIcon className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </footer>
  );
}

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
              tabIndex={0}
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
                tabIndex={0}
                type="button"
                onClick={onOpenMcpHub}
                className="inline-flex items-center gap-1 hover:text-ink"
                title="Manage connected MCP servers"
              >
                <WrenchIcon className="size-3" aria-hidden="true" />
                <span>
                  {countLabel(status.toolCount, 'tool')}
                  {status.externalServers?.length ? ` · ${status.externalServers.length} ext` : ''}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {signedIn && status?.enabled ? (
          <button
            tabIndex={0}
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
          tabIndex={0}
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
