import { useState } from 'react';
import {
  BotIcon,
  CheckCircle2Icon,
  CopyIcon,
  Loader2Icon,
  ShieldAlertIcon,
  WrenchIcon,
  XCircleIcon,
} from 'lucide-react';
import { RawJsonView } from '@linearbits/design/ui/RawJsonView';
import { clipboardWriteSupported, copyText } from '@/platform/clipboard';
import type {
  AiCoachMessage,
  AiCoachPendingConfirmation,
  AiCoachToolStep,
} from '@/platform/api/aiCoachChatApi';

interface TextSegment {
  kind: 'text' | 'code';
  lang?: string;
  body: string;
}

function splitCodeFences(content: string): TextSegment[] {
  const segments: TextSegment[] = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ kind: 'text', body: content.slice(lastIdx, match.index) });
    }
    segments.push({
      kind: 'code',
      ...(match[1] ? { lang: match[1] } : {}),
      body: match[2]?.replace(/\n$/, '') ?? '',
    });
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < content.length) {
    segments.push({ kind: 'text', body: content.slice(lastIdx) });
  }
  return segments;
}

function CodeBlock({ lang, body }: { lang?: string; body: string }) {
  const [copied, setCopied] = useState(false);
  const canCopy = clipboardWriteSupported();
  return (
    <div className="my-2 overflow-hidden rounded-md border border-edge bg-surface-100">
      <div className="flex items-center justify-between border-b border-edge/60 bg-panel2/80 px-2.5 py-1 text-2xs text-ink3">
        <span className="font-mono uppercase tracking-wide">{lang || 'code'}</span>
        {canCopy ? (
          <button
            tabIndex={0}
            type="button"
            className="inline-flex items-center gap-1 text-ink2 transition hover:text-ink"
            onClick={() => {
              void copyText(body).then((ok) => {
                if (ok) {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }
              });
            }}
          >
            <CopyIcon className="size-3" aria-hidden="true" />
            {copied ? 'Copied' : 'Copy'}
          </button>
        ) : null}
      </div>
      <pre className="overflow-x-auto p-2.5 font-mono text-2xs leading-relaxed text-ink">
        <code>{body}</code>
      </pre>
    </div>
  );
}

export function AiCoachMessageContent({ content }: { content: string }) {
  const segments = splitCodeFences(content);
  return (
    <div className="space-y-1 text-xs leading-relaxed text-ink">
      {segments.map((seg, idx) =>
        seg.kind === 'code' ? (
          <CodeBlock key={idx} {...(seg.lang ? { lang: seg.lang } : {})} body={seg.body} />
        ) : (
          <p key={idx} className="whitespace-pre-wrap break-words">
            {seg.body}
          </p>
        ),
      )}
    </div>
  );
}

export function AiCoachToolTraceList({
  steps,
  running,
}: {
  steps: readonly AiCoachToolStep[];
  running?: readonly { name: string; source?: string }[];
}) {
  if (!steps.length && !running?.length) return null;
  return (
    <div className="mt-1.5 space-y-1 rounded-md border border-edge/70 bg-panel2/50 px-2.5 py-1.5 text-2xs">
      <div className="flex items-center gap-1.5 font-medium text-ink2">
        <WrenchIcon className="size-3" aria-hidden="true" />
        <span>MCP activity</span>
      </div>
      <ul className="space-y-1">
        {steps.map((step, i) => (
          <li
            key={`${step.name}-${i}`}
            className="flex items-center justify-between gap-2 text-ink3"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-ink2">
              {step.ok ? (
                <CheckCircle2Icon className="size-3 shrink-0 text-emerald-500" aria-hidden="true" />
              ) : (
                <XCircleIcon className="size-3 shrink-0 text-rose-500" aria-hidden="true" />
              )}
              <span className="truncate">
                {step.name}
                {step.source ? ` · ${step.source}` : ''}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">{step.durationMs}ms</span>
          </li>
        ))}
        {running?.map((r, i) => (
          <li
            key={`run-${r.name}-${i}`}
            className="flex items-center justify-between gap-2 text-ink3"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-ink2">
              <Loader2Icon
                className="size-3 shrink-0 animate-spin text-accent"
                aria-hidden="true"
              />
              <span className="truncate">
                {r.name}
                {r.source ? ` · ${r.source}` : ''}
              </span>
            </span>
            <span className="shrink-0">running…</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AiCoachPendingCard({
  pending,
  busy,
  onApprove,
  onDecline,
}: {
  pending: AiCoachPendingConfirmation;
  busy: boolean;
  onApprove: (editedArgs?: unknown) => void;
  onDecline: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [argsDraft, setArgsDraft] = useState(() =>
    pending.arguments !== undefined ? JSON.stringify(pending.arguments, null, 2) : '{}',
  );
  const [parseError, setParseError] = useState<string | null>(null);

  const handleApprove = () => {
    if (!editing) {
      onApprove();
      return;
    }
    try {
      const parsed = JSON.parse(argsDraft) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setParseError('Arguments must be a JSON object.');
        return;
      }
      setParseError(null);
      onApprove(parsed);
    } catch {
      setParseError('Invalid JSON syntax.');
    }
  };

  return (
    <div
      data-testid="coach-drawer-confirm-card"
      className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-2xs text-ink"
    >
      <div className="flex items-start gap-2">
        <ShieldAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {pending.kind === 'resource' ? 'Approve external resource read' : 'Approve MCP action'}:{' '}
            <code className="font-mono">{pending.name}</code>
          </p>
          <p className="text-ink3">
            Server: {pending.serverName} · Review arguments before running.
          </p>
          {editing ? (
            <div className="mt-2 space-y-1">
              <textarea
                value={argsDraft}
                onChange={(e) => setArgsDraft(e.target.value)}
                rows={6}
                className="w-full rounded border border-edge bg-panel p-2 font-mono text-2xs text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
                aria-label="Edit MCP tool arguments JSON"
              />
              {parseError ? <p className="text-rose-500">{parseError}</p> : null}
            </div>
          ) : pending.arguments != null ? (
            <RawJsonView
              data={pending.arguments}
              copyLabel="Copy arguments"
              className="mt-2 max-h-48"
            />
          ) : null}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              tabIndex={0}
              type="button"
              disabled={busy}
              data-testid="coach-drawer-approve-btn"
              onClick={handleApprove}
              className="rounded-md bg-amber-600 px-3 py-1.5 font-medium text-white transition hover:bg-amber-500 disabled:opacity-50"
            >
              {busy ? 'Running…' : 'Approve & run'}
            </button>
            <button
              tabIndex={0}
              type="button"
              disabled={busy}
              data-testid="coach-drawer-decline-btn"
              onClick={onDecline}
              className="rounded-md border border-edge bg-panel px-3 py-1.5 text-ink2 transition hover:text-ink disabled:opacity-50"
            >
              Decline
            </button>
            {pending.kind !== 'resource' ? (
              <button
                tabIndex={0}
                type="button"
                disabled={busy}
                onClick={() => setEditing((v) => !v)}
                className="text-ink3 underline-offset-2 hover:text-ink hover:underline"
              >
                {editing ? 'View JSON' : 'Edit JSON'}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AiCoachMessageRow({ message }: { message: AiCoachMessage }) {
  if (message.role === 'tool') return null;
  if (message.role === 'assistant' && !message.content.trim() && !message.toolTrace?.length) {
    return null;
  }
  const isUser = message.role === 'user';
  return (
    <div className={isUser ? 'flex justify-end' : 'flex justify-start'}>
      <div
        className={
          isUser
            ? 'max-w-[85%] rounded-2xl rounded-br-sm bg-accent px-3 py-2 text-xs leading-relaxed text-accent-contrast shadow-sm'
            : 'w-full max-w-[96%] rounded-xl border border-edge/80 bg-panel2/60 px-3 py-2.5'
        }
      >
        {isUser ? (
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        ) : (
          <>
            <div className="mb-1 flex items-center gap-1.5 text-2xs text-ink3">
              <BotIcon className="size-3.5 text-accent" aria-hidden="true" />
              <span className="font-medium text-ink2">AI Coach</span>
              {message.model ? (
                <span className="truncate font-mono opacity-80">· {message.model}</span>
              ) : null}
            </div>
            {message.content ? <AiCoachMessageContent content={message.content} /> : null}
            {message.toolTrace?.length ? <AiCoachToolTraceList steps={message.toolTrace} /> : null}
          </>
        )}
      </div>
    </div>
  );
}
