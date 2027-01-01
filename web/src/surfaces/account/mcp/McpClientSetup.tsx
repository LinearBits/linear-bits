import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { useId, useState, type ReactNode } from 'react';
import { CheckIcon, CopyIcon, ExternalLinkIcon, PlugIcon } from 'lucide-react';
import { Button } from '@linearbits/shared/ui/formControls';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { buildClientSetups } from './mcpPermissions';

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const { copied, copy } = useCopyFeedback(2000);
  return (
    <Button
      variant="ghost"
      className="min-h-11 border border-border-control bg-control hover:border-border-control-hover sm:min-h-9"
      onClick={() => void copy(value)}
    >
      {copied ? (
        <CheckIcon className="size-3.5 text-good" aria-hidden />
      ) : (
        <CopyIcon className="size-3.5" aria-hidden />
      )}
      {copied ? 'Copied' : label}
    </Button>
  );
}

/** The server URL and per-assistant steps, shared by /mcp and the profile hub. */
export function McpClientSetup({
  mcpUrl,
  token,
  aside,
}: {
  mcpUrl: string;
  token?: string | undefined;
  aside?: ReactNode;
}) {
  const [clientId, setClientId] = useState('chatgpt');
  const panelId = useId();
  const setups = buildClientSetups(mcpUrl, token);
  const active = setups.find((s) => s.id === clientId) ?? setups[0]!;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-foreground-lighter">Server URL</div>
          <div className="relative mt-1">
            <code className="block overflow-x-auto whitespace-nowrap rounded-md border border-border-control bg-field px-3 py-2 pe-7 font-mono text-xs text-ink sm:pe-3">
              {mcpUrl}
            </code>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-px end-px w-6 rounded-e-md bg-gradient-to-l from-field to-transparent sm:hidden"
            />
          </div>
        </div>
        <CopyButton value={mcpUrl} label="Copy URL" />
        {aside}
      </div>

      <div className="relative">
        <div
          className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 pe-6 sm:flex-wrap sm:overflow-visible sm:pb-0 sm:pe-0"
          role="tablist"
          aria-label="Your assistant"
          onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
        >
          {setups.map((s) => (
            <button
              tabIndex={s.id === active.id ? 0 : -1}
              key={s.id}
              id={`${panelId}-${s.id}`}
              type="button"
              role="tab"
              aria-selected={s.id === active.id}
              aria-controls={panelId}
              onClick={() => setClientId(s.id)}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-md border px-3 py-1.5 text-[12px] font-medium transition-colors sm:min-h-8 ${
                s.id === active.id
                  ? 'border-border-default bg-surface-200 text-ink shadow-xs'
                  : 'border-transparent text-foreground-light hover:text-ink'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 end-0 w-7 bg-gradient-to-l from-panel to-transparent sm:hidden"
        />
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={`${panelId}-${active.id}`}
        className="flex flex-col gap-3 rounded-lg border border-border-default bg-surface-75 p-4"
      >
        <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink">
          {active.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {active.note ? <p className="text-xs text-foreground-light">{active.note}</p> : null}
        {active.actions ? (
          <div className="flex flex-wrap gap-2">
            {active.actions.map((action) => (
              <a
                key={action.url}
                href={action.url}
                {...(action.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className="inline-flex items-center gap-1.5 rounded-md border border-border-brand bg-brand-200/30 px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-brand-200/50"
              >
                <PlugIcon className="size-3.5" aria-hidden />
                {action.label}
                {action.external ? (
                  <ExternalLinkIcon className="size-3 opacity-70" aria-hidden />
                ) : null}
              </a>
            ))}
          </div>
        ) : null}
        {active.blocks?.map((block) => (
          <div key={block.label} className="flex flex-col gap-1">
            <div className="text-xs text-foreground-light">{block.label}</div>
            <div className="flex items-start gap-2">
              <pre className="min-w-0 flex-1 overflow-auto rounded-md border border-border-default bg-field p-3 font-mono text-xs leading-relaxed text-ink">
                {block.code}
              </pre>
              <CopyButton value={block.code} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
