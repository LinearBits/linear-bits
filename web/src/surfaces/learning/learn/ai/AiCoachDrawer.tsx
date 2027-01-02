import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2Icon, Trash2Icon } from 'lucide-react';
import {
  confirmAiCoachTool,
  createAiCoachThread,
  deleteAiCoachThread,
  getAiCoachStatus,
  getAiCoachThread,
  listAiCoachThreads,
  streamAiCoachMessage,
  type AiCoachMessage,
  type AiCoachStatusResponse,
  type AiCoachStreamEvent,
  type AiCoachThread,
  type AiCoachToolStep,
} from '@/platform/api/aiCoachChatApi';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { useAuthOptional } from '@/platform/session/authContext';
import { useWorkspaceChrome } from '@/store/workspace';
import {
  closeAiCoachDrawer,
  consumeAiCoachDraftPrompt,
  useAiCoachDrawerState,
} from '@/store/study/aiCoachDrawerStore';
import { confirmDeleteConversation } from './confirmDeleteConversation';
import { useCoachDrawerDismissal } from './useCoachDrawerDismissal';
import { useMcpToolsPref } from './useMcpToolsPref';
import {
  AiCoachDrawerComposer,
  AiCoachDrawerHeader,
  defaultContextForPath,
} from './AiCoachDrawerParts';
import { AiCoachDrawerIntro } from './AiCoachDrawerIntro';
import { openPromptBlank } from './prompts/coachPromptModel';
import {
  AiCoachMessageContent,
  AiCoachMessageRow,
  AiCoachPendingCard,
  AiCoachToolTraceList,
} from './AiCoachMessageBubble';

// Thirty prompts and their dialogs load when they are asked for, not with the drawer.
const CoachPromptDialog = lazy(() =>
  import('./prompts/CoachPromptDialog').then((module) => ({ default: module.CoachPromptDialog })),
);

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
  const [promptDialog, setPromptDialog] = useState<'pick' | 'save' | null>(null);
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
  const promptBlanksRef = useRef<readonly string[]>([]);
  const loadSeqRef = useRef(0);
  const deletingRef = useRef(false);
  const activeThreadIdRef = useRef<string | null>(null);
  const optimisticIdRef = useRef<string | null>(null);
  const lastFreshNonceRef = useRef(drawer.freshNonce);
  const suppressAutoLoadRef = useRef(drawer.freshNonce > 0);

  useEffect(() => {
    activeThreadIdRef.current = activeThread?.id ?? null;
  }, [activeThread?.id]);

  const resolvedContext = useMemo(() => {
    if (drawer.activeContext) return drawer.activeContext;
    return { contextKind: defaultContextForPath(pathname) };
  }, [drawer.activeContext, pathname]);

  useCoachDrawerDismissal(drawer.open);

  // Prefill prompt passed from "Open in Coach chat" handoffs.
  useEffect(() => {
    if (drawer.open && drawer.draftPrompt) {
      setDraft(drawer.draftPrompt);
      consumeAiCoachDraftPrompt();
      inputRef.current?.focus();
    }
  }, [drawer.open, drawer.draftNonce, drawer.draftPrompt]);

  // Start a clean thread when handed off from a specific item ("Open chat")
  // so we never append a Learn question onto an unrelated Jobs/ERP thread.
  useEffect(() => {
    if (drawer.freshNonce === lastFreshNonceRef.current) return;
    lastFreshNonceRef.current = drawer.freshNonce;
    suppressAutoLoadRef.current = true;
    loadSeqRef.current++;
    optimisticIdRef.current = null;
    abortRef.current?.abort();
    activeThreadIdRef.current = null;
    setActiveThread(null);
    setMessages([]);
    setStreamText('');
    setLiveSteps([]);
    setRunningTools([]);
    setError(null);
  }, [drawer.freshNonce]);

  // Reset account-bound state on account changes.
  useEffect(() => {
    loadSeqRef.current++;
    optimisticIdRef.current = null;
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

  const reloadThread = useCallback(async (id: string, seq: number) => {
    try {
      const detail = await getAiCoachThread(id);
      if (loadSeqRef.current !== seq) return;
      setActiveThread(detail.thread);
      setMessages(detail.messages);
      return detail.messages;
    } catch {
      // Keep current view if refresh fails.
    }
    return null;
  }, []);

  const loadStatusAndThreads = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoadingThreads(true);
    setError(null);
    try {
      const [st, list] = await Promise.all([
        getAiCoachStatus(),
        signedIn ? listAiCoachThreads() : Promise.resolve([]),
      ]);
      if (loadSeqRef.current !== seq) return;
      setStatus(st);
      setThreads(list);
      const skipAutoLoad = suppressAutoLoadRef.current;
      suppressAutoLoadRef.current = false;
      if (signedIn && list.length > 0 && !activeThreadIdRef.current && !skipAutoLoad) {
        const detail = await getAiCoachThread(list[0]!.id);
        if (loadSeqRef.current !== seq) return;
        setActiveThread(detail.thread);
        setMessages(detail.messages);
      }
    } catch (e) {
      if (loadSeqRef.current !== seq) return;
      setError(e instanceof Error ? e.message : 'Could not load AI Coach.');
    } finally {
      if (loadSeqRef.current === seq) setLoadingThreads(false);
    }
  }, [signedIn]);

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
    const seq = ++loadSeqRef.current;
    optimisticIdRef.current = null;
    setError(null);
    abortRef.current?.abort();
    try {
      const detail = await getAiCoachThread(id);
      if (loadSeqRef.current !== seq) return;
      setActiveThread(detail.thread);
      setMessages(detail.messages);
      setStreamText('');
      setLiveSteps([]);
      setRunningTools([]);
    } catch (e) {
      if (loadSeqRef.current !== seq) return;
      setError(e instanceof Error ? e.message : 'Could not open conversation.');
    }
  };

  const startNewThread = () => {
    loadSeqRef.current++;
    optimisticIdRef.current = null;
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
    if (deletingRef.current) return;
    deletingRef.current = true;
    try {
      if (!(await confirmDeleteConversation())) return;
      await deleteAiCoachThread(id);
      const next = threads.filter((t) => t.id !== id);
      setThreads((prev) => prev.filter((t) => t.id !== id));
      if (activeThreadIdRef.current === id) {
        if (next.length > 0) await selectThread(next[0]!.id);
        else startNewThread();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete conversation.');
    } finally {
      deletingRef.current = false;
    }
  };

  const handleStreamEvent = useCallback(
    (ev: AiCoachStreamEvent) => {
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
        optimisticIdRef.current = null;
        const tid = activeThreadIdRef.current;
        if (tid) void reloadThread(tid, loadSeqRef.current);
      } else if (ev.type === 'done') {
        const resp = ev.response;
        const optId = optimisticIdRef.current;
        optimisticIdRef.current = null;
        if (!resp?.thread?.id) return;
        setActiveThread(resp.thread);
        setThreads((prev) => [resp.thread, ...prev.filter((t) => t.id !== resp.thread.id)]);
        setMessages((prev) => [
          ...(optId ? prev.filter((m) => m.id !== optId) : prev),
          ...(resp.appendedMessages ?? []),
        ]);
        setStreamText('');
        setLiveSteps([]);
        setRunningTools([]);
      }
    },
    [reloadThread],
  );

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? draft).trim();
    if (!content || sending || !signedIn || !status?.enabled) return;
    // Only the blanks a prompt left: double brackets in someone's own code are theirs.
    const blank = textOverride ? undefined : openPromptBlank(draft, promptBlanksRef.current);
    if (blank) {
      setError(`Fill in or delete “${blank.name}” in your message, then send it.`);
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(blank.at, blank.at + blank.text.length);
      return;
    }
    setError(null);
    setSending(true);
    setStreamText('');
    setLiveSteps([]);
    setRunningTools([]);
    if (!textOverride) {
      setDraft('');
      promptBlanksRef.current = [];
    }
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = loadSeqRef.current;
    let thread = activeThread;
    let optId: string | null = null;
    // The learner may repeat a message ("continue"), so its text alone does not show it was saved.
    const isSameQuestion = (m: AiCoachMessage) => m.role === 'user' && m.content === content;
    const askedBefore = messages.filter(
      (m) => isSameQuestion(m) && !m.id.startsWith('opt-'),
    ).length;
    try {
      if (!thread) {
        thread = await createAiCoachThread({
          contextKind: resolvedContext.contextKind,
          ...(resolvedContext.contextItemId
            ? { contextItemId: resolvedContext.contextItemId }
            : {}),
          ...(resolvedContext.contextMeta ? { contextMeta: resolvedContext.contextMeta } : {}),
        });
        if (controller.signal.aborted) {
          throw new DOMException('Stopped before the message was sent', 'AbortError');
        }
        setActiveThread(thread);
        activeThreadIdRef.current = thread.id;
        setThreads((prev) => [thread!, ...prev]);
      }
      optId = `opt-${Date.now()}`;
      optimisticIdRef.current = optId;
      setMessages((prev) => [
        ...prev,
        {
          id: optId!,
          threadId: thread!.id,
          seq: prev.length + 1,
          role: 'user',
          content,
          createdAt: new Date().toISOString(),
        },
      ]);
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
      if (thread && optId) {
        const saved = await reloadThread(thread.id, seq);
        // The server refused the message before saving it (a daily limit, say):
        // the reload dropped it from the view, so put the text back.
        if (saved && !textOverride && saved.filter(isSameQuestion).length <= askedBefore) {
          setDraft((current) => current || content);
        }
      } else if (!textOverride) {
        setDraft((current) => current || content);
      }
      optimisticIdRef.current = null;
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setSending(false);
    }
  };

  const handleConfirm = async (approved: boolean, editedArgs?: unknown) => {
    if (!activeThread?.pendingConfirmation || sending || !status?.enabled) return;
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

  const insertPrompt = (text: string, blanks: readonly string[]) => {
    promptBlanksRef.current = [...promptBlanksRef.current, ...blanks];
    setDraft((current) => (current.trim() ? `${current.trimEnd()}\n\n${text}` : text));
    // The closing dialog gives focus back to its button first.
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
  };

  if (!drawer.open) return null;

  const providerLabel = status?.provider.configured
    ? `${status.provider.model || status.provider.provider} · ${status.provider.byok ? 'BYOK' : 'Platform'}`
    : 'Configure LLM';

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-label="LinearBits AI Coach"
      data-testid="ai-coach-drawer"
      className="fixed inset-y-0 end-0 z-[70] flex w-full max-w-[440px] flex-col border-s border-edge bg-panel shadow-2xl"
    >
      <AiCoachDrawerHeader
        contextKind={resolvedContext.contextKind}
        providerLabel={providerLabel}
        status={status}
        signedIn={signedIn}
        onOpenSettings={openAiSettings}
        onOpenMcpHub={() => {
          closeAiCoachDrawer();
          navigateToAppUrl('/profile?mcp=servers#integrations');
        }}
        onNewThread={startNewThread}
        onClose={closeAiCoachDrawer}
      />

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
              tabIndex={0}
              type="button"
              onClick={() => void handleDeleteThread(activeThread.id)}
              title="Delete conversation"
              aria-label="Delete conversation"
              className="rounded p-1 text-ink3 transition hover:bg-panel hover:text-bad"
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
        ) : !messages.length && !sending && status?.enabled ? (
          <AiCoachDrawerIntro
            status={status}
            contextKind={resolvedContext.contextKind}
            onOpenSettings={openAiSettings}
            onOpenPrompts={() => setPromptDialog('pick')}
            onSend={(text) => void sendMessage(text)}
          />
        ) : null}

        {messages.map((m) => (
          <AiCoachMessageRow key={m.id} message={m} />
        ))}

        {sending || streamText || liveSteps.length || runningTools.length ? (
          <div className="flex justify-start">
            <div className="w-full max-w-[96%] rounded-xl border border-edge/80 bg-panel2/60 px-3 py-2.5">
              <div role="status" className="mb-1 flex items-center gap-1.5 text-2xs text-ink3">
                <Loader2Icon className="size-3.5 animate-spin text-accent" aria-hidden="true" />
                <span className="font-medium text-ink2">AI Coach</span>
                <span className="sr-only">is answering</span>
              </div>
              {streamText ? <AiCoachMessageContent content={streamText} /> : null}
              <AiCoachToolTraceList steps={liveSteps} running={runningTools} />
            </div>
          </div>
        ) : null}

        {activeThread?.pendingConfirmation && !sending && status?.enabled ? (
          <AiCoachPendingCard
            key={
              activeThread.pendingConfirmation.toolCallId || activeThread.pendingConfirmation.name
            }
            pending={activeThread.pendingConfirmation}
            busy={sending}
            onApprove={(editedArgs) => void handleConfirm(true, editedArgs)}
            onDecline={() => void handleConfirm(false)}
          />
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-md border border-bad/40 bg-bad/10 px-3 py-2 text-xs text-bad"
          >
            {error}
          </div>
        ) : null}
      </div>

      <AiCoachDrawerComposer
        enabled={status?.enabled}
        onRetry={() => void loadStatusAndThreads()}
        inputRef={inputRef}
        draft={draft}
        signedIn={signedIn}
        sending={sending}
        useMcpTools={useMcpTools}
        onToggleMcpTools={setUseMcpTools}
        onDraftChange={setDraft}
        onSend={() => void sendMessage()}
        onStop={() => abortRef.current?.abort()}
        onOpenPrompts={() => setPromptDialog('pick')}
        onSavePrompt={() => setPromptDialog('save')}
      />
      {promptDialog ? (
        <Suspense
          fallback={
            <span role="status" className="sr-only">
              Loading prompts
            </span>
          }
        >
          <CoachPromptDialog
            mode={promptDialog}
            draft={draft}
            subject={drawer.activeContext?.label}
            onInsert={insertPrompt}
            onClose={() => setPromptDialog(null)}
          />
        </Suspense>
      ) : null}
    </aside>
  );
}
