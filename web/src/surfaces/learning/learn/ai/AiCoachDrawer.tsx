import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BotIcon,
  Loader2Icon,
  PlusIcon,
  SendIcon,
  SettingsIcon,
  SquareIcon,
  Trash2Icon,
  WrenchIcon,
  XIcon,
} from 'lucide-react';
import {
  confirmAiCoachTool,
  createAiCoachThread,
  deleteAiCoachThread,
  getAiCoachStatus,
  getAiCoachThread,
  listAiCoachThreads,
  streamAiCoachMessage,
  type AiCoachContextKind,
  type AiCoachMessage,
  type AiCoachStatusResponse,
  type AiCoachStreamEvent,
  type AiCoachThread,
  type AiCoachToolStep,
} from '@/platform/api/aiCoachChatApi';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { productModeForPathname } from '@/lib/navigation/productMode';
import { useAuthOptional } from '@/platform/session/authContext';
import { useWorkspaceChrome } from '@/store/workspace';
import {
  closeAiCoachDrawer,
  consumeAiCoachDraftPrompt,
  useAiCoachDrawerState,
} from '@/store/study/aiCoachDrawerStore';
import { useMcpToolsPref } from './useMcpToolsPref';
import {
  AiCoachMessageContent,
  AiCoachMessageRow,
  AiCoachPendingCard,
  AiCoachToolTraceList,
} from './AiCoachMessageBubble';

function defaultContextForPath(pathname: string): AiCoachContextKind {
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

export function AiCoachDrawer() {
  const auth = useAuthOptional();
  const signedIn = Boolean(auth && !auth.isAnonymous && auth.userId);
  const pathname = useAppPathname();
  const drawer = useAiCoachDrawerState();
  const { setSettingsOpen, setSettingsTab } = useWorkspaceChrome();
  const [useMcpTools, setUseMcpTools] = useMcpToolsPref();
  const openAiSettings = () => {
    setSettingsTab('profile');
    setSettingsOpen(true);
  };

  const [status, setStatus] = useState<AiCoachStatusResponse | null>(null);
  const [threads, setThreads] = useState<AiCoachThread[]>([]);
  const [activeThread, setActiveThread] = useState<AiCoachThread | null>(null);
  const [messages, setMessages] = useState<AiCoachMessage[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [streamText, setStreamText] = useState('');
  const [liveSteps, setLiveSteps] = useState<AiCoachToolStep[]>([]);
  const [runningTools, setRunningTools] = useState<
    Array<{ toolCallId?: string; name: string; source?: string }>
  >([]);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const resolvedContext = useMemo(() => {
    if (drawer.activeContext) return drawer.activeContext;
    return { contextKind: defaultContextForPath(pathname) };
  }, [drawer.activeContext, pathname]);

  // Escape closes the open drawer (Cmd/Ctrl+J toggle lives once in App.tsx).
  useEffect(() => {
    if (!drawer.open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeAiCoachDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawer.open]);

  // Prefill prompt passed from "Open in Coach chat" handoffs.
  useEffect(() => {
    if (drawer.open && drawer.draftPrompt) {
      setDraft(drawer.draftPrompt);
      consumeAiCoachDraftPrompt();
      inputRef.current?.focus();
    }
  }, [drawer.open, drawer.draftNonce, drawer.draftPrompt]);

  // Reset account-bound state on account changes.
  useEffect(() => {
    abortRef.current?.abort();
    setStatus(null);
    setThreads([]);
    setActiveThread(null);
    setMessages([]);
    setStreamText('');
    setLiveSteps([]);
    setRunningTools([]);
    setError(null);
  }, [auth?.userId]);

  const loadStatusAndThreads = useCallback(async () => {
    setLoadingThreads(true);
    setError(null);
    try {
      const [st, list] = await Promise.all([
        getAiCoachStatus(),
        signedIn ? listAiCoachThreads() : Promise.resolve([]),
      ]);
      setStatus(st);
      setThreads(list);
      if (signedIn && list.length > 0 && !activeThread) {
        const first = list[0]!;
        const detail = await getAiCoachThread(first.id);
        setActiveThread(detail.thread);
        setMessages(detail.messages);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load AI Coach.');
    } finally {
      setLoadingThreads(false);
    }
  }, [activeThread, signedIn]);

  useEffect(() => {
    if (!drawer.open) return;
    void loadStatusAndThreads();
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawer.open, signedIn]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [
    messages.length,
    streamText,
    liveSteps.length,
    runningTools.length,
    activeThread?.pendingConfirmation,
  ]);

  const selectThread = async (id: string) => {
    setError(null);
    abortRef.current?.abort();
    try {
      const detail = await getAiCoachThread(id);
      setActiveThread(detail.thread);
      setMessages(detail.messages);
      setStreamText('');
      setLiveSteps([]);
      setRunningTools([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open conversation.');
    }
  };

  const startNewThread = () => {
    abortRef.current?.abort();
    setActiveThread(null);
    setMessages([]);
    setStreamText('');
    setLiveSteps([]);
    setRunningTools([]);
    setError(null);
    inputRef.current?.focus();
  };

  const handleDeleteThread = async (id: string) => {
    try {
      await deleteAiCoachThread(id);
      const next = threads.filter((t) => t.id !== id);
      setThreads(next);
      if (activeThread?.id === id) {
        if (next.length > 0) await selectThread(next[0]!.id);
        else startNewThread();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete conversation.');
    }
  };

  const handleStreamEvent = useCallback((ev: AiCoachStreamEvent) => {
    if (ev.type === 'delta') {
      setStreamText((prev) => prev + ev.delta);
    } else if (ev.type === 'tool_start') {
      setRunningTools((prev) => [
        ...prev,
        {
          ...(ev.toolCallId ? { toolCallId: ev.toolCallId } : {}),
          name: ev.name,
          ...(ev.source ? { source: ev.source } : {}),
        },
      ]);
    } else if (ev.type === 'tool_result') {
      setRunningTools((prev) =>
        prev.filter((r) => (ev.toolCallId ? r.toolCallId !== ev.toolCallId : r.name !== ev.name)),
      );
      setLiveSteps((prev) => [
        ...prev,
        {
          name: ev.name,
          ...(ev.source ? { source: ev.source } : {}),
          ok: ev.ok,
          durationMs: ev.durationMs,
        },
      ]);
    } else if (ev.type === 'pending_confirmation') {
      setActiveThread((prev) =>
        prev ? { ...prev, pendingConfirmation: ev.pendingConfirmation } : prev,
      );
    } else if (ev.type === 'error') {
      setError(ev.error);
    } else if (ev.type === 'done') {
      const resp = ev.response;
      setActiveThread(resp.thread);
      setThreads((prev) => {
        const rest = prev.filter((t) => t.id !== resp.thread.id);
        return [resp.thread, ...rest];
      });
      setMessages((prev) => [...prev, ...(resp.appendedMessages ?? [])]);
      setStreamText('');
      setLiveSteps([]);
      setRunningTools([]);
    }
  }, []);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? draft).trim();
    if (!content || sending || !signedIn) return;
    setError(null);
    setSending(true);
    setStreamText('');
    setLiveSteps([]);
    setRunningTools([]);
    if (!textOverride) setDraft('');
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let thread = activeThread;
      if (!thread) {
        thread = await createAiCoachThread({
          contextKind: resolvedContext.contextKind,
          ...(resolvedContext.contextItemId
            ? { contextItemId: resolvedContext.contextItemId }
            : {}),
          ...(resolvedContext.contextMeta ? { contextMeta: resolvedContext.contextMeta } : {}),
        });
        setActiveThread(thread);
        setThreads((prev) => [thread!, ...prev]);
      }
      await streamAiCoachMessage(
        {
          threadId: thread.id,
          content,
          useTools: useMcpTools,
          contextKind: resolvedContext.contextKind,
          ...(resolvedContext.contextItemId
            ? { contextItemId: resolvedContext.contextItemId }
            : {}),
          ...(resolvedContext.contextMeta ? { contextMeta: resolvedContext.contextMeta } : {}),
        },
        handleStreamEvent,
        controller.signal,
      );
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        setError(e instanceof Error ? e.message : 'Could not send message.');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setSending(false);
    }
  };

  const handleConfirm = async (approved: boolean, editedArgs?: unknown) => {
    if (!activeThread?.pendingConfirmation || sending) return;
    setError(null);
    setSending(true);
    setStreamText('');
    setLiveSteps([]);
    setRunningTools([]);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await confirmAiCoachTool(
        {
          threadId: activeThread.id,
          approved,
          ...(activeThread.pendingConfirmation.toolCallId
            ? { toolCallId: activeThread.pendingConfirmation.toolCallId }
            : {}),
          ...(editedArgs !== undefined ? { arguments: editedArgs } : {}),
        },
        handleStreamEvent,
        controller.signal,
      );
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        setError(e instanceof Error ? e.message : 'Could not process confirmation.');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setSending(false);
    }
  };

  if (!drawer.open) return null;

  const providerLabel = status?.provider.configured
    ? `${status.provider.model || status.provider.provider} · ${status.provider.byok ? 'BYOK' : 'Platform'}`
    : 'Configure LLM';

  const visiblePrompts = (status?.prompts ?? []).slice(0, 6);

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label="LinearBits AI Coach"
      data-testid="ai-coach-drawer"
      className="fixed inset-y-0 right-0 z-[70] flex w-full max-w-[440px] flex-col border-l border-edge bg-panel shadow-2xl"
    >
      <header className="flex items-center justify-between gap-2 border-b border-edge px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
            <BotIcon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <strong className="truncate text-sm font-semibold text-ink">AI Coach</strong>
              <span className="rounded bg-panel2 px-1.5 py-0.5 text-2xs uppercase tracking-wide text-ink3">
                {resolvedContext.contextKind}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-2xs text-ink3">
              <button
                type="button"
                onClick={openAiSettings}
                className="inline-flex items-center gap-1 hover:text-ink"
                title="Configure LLM provider and AI Coach route"
              >
                <SettingsIcon className="size-3" aria-hidden="true" />
                <span className="truncate max-w-[160px]">{providerLabel}</span>
              </button>
              {status?.mcpAvailable ? (
                <button
                  type="button"
                  onClick={() => {
                    closeAiCoachDrawer();
                    navigateToAppUrl('/profile?section=integrations&mcp=servers');
                  }}
                  className="inline-flex items-center gap-1 hover:text-ink"
                  title="Manage connected MCP servers"
                >
                  <WrenchIcon className="size-3" aria-hidden="true" />
                  <span>
                    {status.toolCount} tools
                    {status.externalServers?.length
                      ? ` · ${status.externalServers.length} ext`
                      : ''}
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
              onClick={startNewThread}
              title="New conversation"
              aria-label="New conversation"
              className="rounded-md p-1.5 text-ink2 transition hover:bg-panel2 hover:text-ink"
            >
              <PlusIcon className="size-4" aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={closeAiCoachDrawer}
            title="Close (Esc)"
            aria-label="Close AI Coach"
            className="rounded-md p-1.5 text-ink2 transition hover:bg-panel2 hover:text-ink"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {signedIn && threads.length > 0 ? (
        <div className="flex items-center gap-1.5 border-b border-edge/60 bg-panel2/40 px-3 py-1.5">
          <select
            aria-label="Select conversation"
            value={activeThread?.id ?? ''}
            onChange={(e) => {
              if (e.target.value) void selectThread(e.target.value);
              else startNewThread();
            }}
            className="min-w-0 flex-1 rounded border border-edge bg-panel px-2 py-1 text-2xs text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
          >
            <option value="">New conversation</option>
            {threads.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          {activeThread ? (
            <button
              type="button"
              onClick={() => void handleDeleteThread(activeThread.id)}
              title="Delete conversation"
              aria-label="Delete conversation"
              className="rounded p-1 text-ink3 transition hover:bg-panel hover:text-rose-500"
            >
              <Trash2Icon className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
        {!signedIn ? (
          <div className="rounded-lg border border-edge bg-panel2/50 p-4 text-center text-xs text-ink2">
            Sign in to chat with AI Coach across Learn, Workspace, Jobs, ERP, and your connected MCP
            servers.
          </div>
        ) : loadingThreads && !messages.length ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-ink3">
            <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
            <span>Loading conversations…</span>
          </div>
        ) : !messages.length && !sending ? (
          <div className="space-y-3 py-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-ink">Ask anything across LinearBits</p>
              <p className="text-xs text-ink3">
                Uses your configured LLM and inner MCP tools. Read-only lookups run automatically;
                writes and external servers always ask first.
              </p>
            </div>
            {!status?.provider.configured ? (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-ink">
                No LLM provider is configured yet.{' '}
                <button
                  type="button"
                  onClick={openAiSettings}
                  className="font-semibold underline underline-offset-2"
                >
                  Open Settings → AI Providers
                </button>
              </div>
            ) : null}
            {visiblePrompts.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-2xs font-medium uppercase tracking-wide text-ink3">
                  MCP prompts
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {visiblePrompts.map((pr) => (
                    <button
                      key={`${pr.source}:${pr.name}`}
                      type="button"
                      onClick={() =>
                        void sendMessage(
                          `Use the MCP prompt "${pr.name}" to help me: ${pr.description}`,
                        )
                      }
                      className="rounded-full border border-edge bg-panel2/60 px-2.5 py-1 text-2xs text-ink2 transition hover:border-accent/50 hover:text-ink"
                    >
                      {pr.title || pr.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {messages.map((m) => (
          <AiCoachMessageRow key={m.id} message={m} />
        ))}

        {sending || streamText || liveSteps.length || runningTools.length ? (
          <div className="flex justify-start">
            <div className="w-full max-w-[96%] rounded-xl border border-edge/80 bg-panel2/60 px-3 py-2.5">
              <div className="mb-1 flex items-center gap-1.5 text-2xs text-ink3">
                <Loader2Icon className="size-3.5 animate-spin text-accent" aria-hidden="true" />
                <span className="font-medium text-ink2">AI Coach</span>
              </div>
              {streamText ? <AiCoachMessageContent content={streamText} /> : null}
              <AiCoachToolTraceList steps={liveSteps} running={runningTools} />
            </div>
          </div>
        ) : null}

        {activeThread?.pendingConfirmation && !sending ? (
          <AiCoachPendingCard
            pending={activeThread.pendingConfirmation}
            busy={sending}
            onApprove={(editedArgs) => void handleConfirm(true, editedArgs)}
            onDecline={() => void handleConfirm(false)}
          />
        ) : null}

        {error ? (
          <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
            {error}
          </div>
        ) : null}
      </div>

      <footer className="border-t border-edge bg-panel px-3 py-2.5">
        <div className="mb-2 flex items-center justify-between gap-2 text-2xs">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink2">
            <input
              type="checkbox"
              checked={useMcpTools}
              onChange={(e) => setUseMcpTools(e.target.checked)}
              className="accent-accent"
            />
            <span>Use inner &amp; external MCP tools</span>
          </label>
          <span className="text-ink3">⌘J toggle</span>
        </div>
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            rows={2}
            value={draft}
            disabled={!signedIn}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder={
              signedIn
                ? 'Ask about lessons, code, Jobs pipeline, ERP records, or MCP tools…'
                : 'Sign in to start chatting'
            }
            className="min-h-[42px] max-h-32 flex-1 resize-none rounded-lg border border-edge bg-panel2/60 px-3 py-2 text-xs text-ink placeholder:text-ink3 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent disabled:opacity-60"
          />
          {sending ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              title="Stop streaming"
              aria-label="Stop streaming"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-edge bg-panel2 text-ink transition hover:text-rose-500"
            >
              <SquareIcon className="size-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!signedIn || !draft.trim()}
              onClick={() => void sendMessage()}
              title="Send message"
              aria-label="Send message"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-contrast transition hover:brightness-105 disabled:opacity-40"
            >
              <SendIcon className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </footer>
    </aside>
  );
}
