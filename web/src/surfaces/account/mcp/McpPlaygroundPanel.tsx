import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import {
  CheckIcon,
  CopyIcon,
  Loader2Icon,
  PlayIcon,
  RefreshCwIcon,
  TerminalSquareIcon,
} from 'lucide-react';
import { RawJsonView } from '@linearbits/design/ui/RawJsonView';
import { Button } from '@linearbits/shared/ui/formControls';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import {
  callMcpPlaygroundTool,
  getMcpPlaygroundCatalog,
  getMcpPlaygroundPrompt,
  readMcpPlaygroundResource,
  type McpPlaygroundCallResult,
  type McpPlaygroundPromptResult,
  type McpPlaygroundResourceResult,
  type McpPlaygroundSource,
} from '@/platform/api/mcpApi';

type PlaygroundTab = 'tools' | 'resources' | 'prompts';

function ResultCopyButton({ text }: { text: string }) {
  const { copied, copy } = useCopyFeedback(2000);
  return (
    <Button variant="ghost" onClick={() => void copy(text)}>
      {copied ? (
        <CheckIcon className="size-3.5" aria-hidden />
      ) : (
        <CopyIcon className="size-3.5" aria-hidden />
      )}
      {copied ? 'Copied' : 'Copy'}
    </Button>
  );
}

/** The arguments a tool needs, filled with its defaults or a placeholder of the right type. */
function argumentsTemplate(tool: McpPlaygroundSource['tools'][number] | undefined): string {
  const template: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(tool?.inputSchema?.properties ?? {})) {
    if (v.default !== undefined) template[k] = v.default;
    else if (tool?.inputSchema?.required?.includes(k)) {
      template[k] =
        v.type === 'integer' || v.type === 'number' ? 1 : v.type === 'boolean' ? true : '';
    }
  }
  return JSON.stringify(template, null, 2);
}

export function McpPlaygroundPanel({ refreshKey }: { refreshKey?: number }) {
  const [sources, setSources] = useState<McpPlaygroundSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSourceId, setSelectedSourceId] = useState('linearbits');
  const [tab, setTab] = useState<PlaygroundTab>('tools');

  const [selectedTool, setSelectedTool] = useState('');
  const [argsText, setArgsText] = useState('{}');
  const [toolResult, setToolResult] = useState<McpPlaygroundCallResult | null>(null);

  const [resourceUri, setResourceUri] = useState('');
  const [resourceResult, setResourceResult] = useState<McpPlaygroundResourceResult | null>(null);

  const [selectedPrompt, setSelectedPrompt] = useState('');
  const [promptArgs, setPromptArgs] = useState<Record<string, string>>({});
  const [promptResult, setPromptResult] = useState<McpPlaygroundPromptResult | null>(null);

  const [running, setRunning] = useState(false);
  // Bumped when the choice changes, so a late answer is not shown under another tool.
  const runSeq = useRef(0);
  const loadSeq = useRef(0);
  const mountedRef = useRef(true);
  const [execError, setExecError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadSeq.current += 1;
      runSeq.current += 1;
    };
  }, []);

  const load = () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setError(null);
    getMcpPlaygroundCatalog()
      .then((res) => {
        if (!mountedRef.current || seq !== loadSeq.current) return;
        const normalized = (res.sources ?? []).map((src) => ({
          ...src,
          tools: src.tools ?? [],
          resources: src.resources ?? [],
          resourceTemplates: src.resourceTemplates ?? [],
          prompts: src.prompts ?? [],
        }));
        setSources(normalized);
        const current =
          normalized.find((s) => s.source === selectedSourceId) ?? normalized[0] ?? null;
        if (current) {
          const sourceChanged = current.source !== selectedSourceId;
          setSelectedSourceId(current.source);
          if (sourceChanged) {
            runSeq.current += 1;
            setRunning(false);
            setToolResult(null);
            setResourceResult(null);
            setPromptResult(null);
            setExecError(null);
            setSelectedTool(current.tools[0]?.name ?? '');
            setArgsText(argumentsTemplate(current.tools[0]));
            setResourceUri(current.resources[0]?.uri ?? '');
            setSelectedPrompt(current.prompts[0]?.name ?? '');
            setPromptArgs({});
          } else {
            if (current.tools.length && !current.tools.some((t) => t.name === selectedTool)) {
              setSelectedTool(current.tools[0]!.name);
              setArgsText(argumentsTemplate(current.tools[0]));
            }
            if (current.resources.length && !resourceUri) {
              setResourceUri(current.resources[0]!.uri);
            }
            if (current.prompts.length && !current.prompts.some((p) => p.name === selectedPrompt)) {
              setSelectedPrompt(current.prompts[0]!.name);
            }
          }
        } else {
          runSeq.current += 1;
          setRunning(false);
          setSelectedTool('');
          setArgsText('{}');
          setResourceUri('');
          setSelectedPrompt('');
          setPromptArgs({});
        }
      })
      .catch((err) => {
        if (!mountedRef.current || seq !== loadSeq.current) return;
        setError(err instanceof Error ? err.message : 'Could not load catalog.');
      })
      .finally(() => {
        if (!mountedRef.current || seq !== loadSeq.current) return;
        setLoading(false);
      });
  };

  const reload = useEffectEvent(load);
  useEffect(() => {
    reload();
  }, [refreshKey]);

  const activeSource = useMemo(
    () => sources.find((s) => s.source === selectedSourceId) ?? sources[0] ?? null,
    [sources, selectedSourceId],
  );

  const activeTool = useMemo(
    () =>
      activeSource?.tools.find((t) => t.name === selectedTool) ?? activeSource?.tools[0] ?? null,
    [activeSource, selectedTool],
  );

  const activePrompt = useMemo(
    () =>
      activeSource?.prompts.find((p) => p.name === selectedPrompt) ??
      activeSource?.prompts[0] ??
      null,
    [activeSource, selectedPrompt],
  );

  const handleSelectTool = (name: string) => {
    runSeq.current += 1;
    setRunning(false);
    setSelectedTool(name);
    setToolResult(null);
    setExecError(null);
    setArgsText(argumentsTemplate(activeSource?.tools.find((t) => t.name === name)));
  };

  const runTool = async () => {
    if (!activeSource || !activeTool || running) return;
    setExecError(null);
    setToolResult(null);
    let parsed: Record<string, unknown> = {};
    try {
      const raw = JSON.parse(argsText || '{}');
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new Error('Arguments must be a JSON object.');
      }
      parsed = raw as Record<string, unknown>;
    } catch (e) {
      setExecError(e instanceof Error ? e.message : 'Invalid JSON arguments.');
      return;
    }
    const seq = ++runSeq.current;
    setRunning(true);
    try {
      const res = await callMcpPlaygroundTool({
        source: activeSource.source,
        tool: activeTool.name,
        arguments: parsed,
      });
      if (mountedRef.current && seq === runSeq.current) setToolResult(res);
    } catch (e) {
      if (mountedRef.current && seq === runSeq.current)
        setExecError(e instanceof Error ? e.message : 'Tool call failed.');
    } finally {
      if (mountedRef.current && seq === runSeq.current) setRunning(false);
    }
  };

  const runResource = async () => {
    if (!activeSource || !resourceUri.trim() || running) return;
    setExecError(null);
    setResourceResult(null);
    const seq = ++runSeq.current;
    setRunning(true);
    try {
      const res = await readMcpPlaygroundResource({
        source: activeSource.source,
        uri: resourceUri.trim(),
      });
      if (mountedRef.current && seq === runSeq.current) setResourceResult(res);
    } catch (e) {
      if (mountedRef.current && seq === runSeq.current)
        setExecError(e instanceof Error ? e.message : 'Resource read failed.');
    } finally {
      if (mountedRef.current && seq === runSeq.current) setRunning(false);
    }
  };

  const runPrompt = async () => {
    if (!activeSource || !activePrompt || running) return;
    setExecError(null);
    setPromptResult(null);
    const seq = ++runSeq.current;
    setRunning(true);
    try {
      const res = await getMcpPlaygroundPrompt({
        source: activeSource.source,
        prompt: activePrompt.name,
        arguments: promptArgs,
      });
      if (mountedRef.current && seq === runSeq.current) setPromptResult(res);
    } catch (e) {
      if (mountedRef.current && seq === runSeq.current)
        setExecError(e instanceof Error ? e.message : 'Prompt render failed.');
    } finally {
      if (mountedRef.current && seq === runSeq.current) setRunning(false);
    }
  };

  if (loading && sources.length === 0) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-ink2">
        <Loader2Icon className="size-4 animate-spin" aria-hidden />
        Loading MCP Inspector catalog…
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-border-default bg-surface-75 p-4 text-sm text-foreground-light">
        <p>{error}</p>
        <Button className="mt-2" variant="ghost" onClick={load}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="mcp-playground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-medium text-ink2" htmlFor="mcp-pg-source">
            Server
          </label>
          <select
            id="mcp-pg-source"
            value={activeSource?.source ?? ''}
            onChange={(e) => {
              const next = sources.find((s) => s.source === e.target.value);
              setSelectedSourceId(e.target.value);
              setToolResult(null);
              setResourceResult(null);
              setPromptResult(null);
              setExecError(null);
              runSeq.current += 1;
              setRunning(false);
              setSelectedTool(next?.tools[0]?.name ?? '');
              setArgsText(argumentsTemplate(next?.tools[0]));
              setResourceUri(next?.resources[0]?.uri ?? '');
              setSelectedPrompt(next?.prompts[0]?.name ?? '');
              setPromptArgs({});
            }}
            className="rounded-md border border-border-control bg-field px-2.5 py-1.5 text-xs text-ink focus:border-border-brand focus:outline-none"
          >
            {sources.map((src) => (
              <option key={src.source} value={src.source}>
                {src.name} ({src.tools.length} tools · {src.resources.length} resources)
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-md border border-border-default bg-surface-75 p-0.5">
          {(['tools', 'resources', 'prompts'] as const).map((t) => (
            <button
              tabIndex={0}
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => {
                runSeq.current += 1;
                setRunning(false);
                setTab(t);
                setExecError(null);
              }}
              className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                tab === t
                  ? 'border border-border-default bg-surface-100 text-ink shadow-xs'
                  : 'border border-transparent text-foreground-light hover:text-ink'
              }`}
            >
              {t}
            </button>
          ))}
          <button
            tabIndex={0}
            type="button"
            onClick={load}
            title="Refresh catalog"
            className="ml-1 rounded p-1 text-foreground-light hover:text-ink"
          >
            <RefreshCwIcon className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>

      {tab === 'tools' && activeSource ? (
        <div className="grid gap-4 md:grid-cols-[minmax(0,220px)_1fr]">
          <div className="flex max-h-80 flex-col gap-1 overflow-auto rounded-lg border border-border-default bg-surface-75 p-2">
            {activeSource.tools.length === 0 ? (
              <p className="p-2 text-xs text-foreground-lighter">No tools available.</p>
            ) : (
              activeSource.tools.map((tool) => (
                <button
                  tabIndex={0}
                  key={tool.name}
                  type="button"
                  aria-pressed={activeTool?.name === tool.name}
                  onClick={() => handleSelectTool(tool.name)}
                  className={`flex flex-col items-start rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
                    activeTool?.name === tool.name
                      ? 'border-border-default bg-surface-100 font-medium text-ink shadow-xs'
                      : 'border-transparent text-foreground-light hover:bg-surface-200/60 hover:text-ink'
                  }`}
                >
                  <span className="font-mono text-xs">{tool.name}</span>
                  {tool.annotations?.readOnlyHint ? (
                    <span className="text-xs text-good">read-only</span>
                  ) : (
                    <span className="text-xs text-warn">write</span>
                  )}
                </button>
              ))
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-border-default bg-surface-100 p-3.5">
            {activeTool ? (
              <>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-mono text-xs font-semibold text-ink">{activeTool.name}</h4>
                    {activeTool.title ? (
                      <span className="text-xs text-foreground-light">{activeTool.title}</span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-foreground-light">{activeTool.description}</p>
                </div>

                <div>
                  <label
                    className="mb-1 block text-xs font-medium text-foreground-light"
                    htmlFor="mcp-pg-args"
                  >
                    Arguments (JSON)
                  </label>
                  <textarea
                    id="mcp-pg-args"
                    rows={5}
                    value={argsText}
                    onChange={(e) => setArgsText(e.target.value)}
                    className="w-full rounded-md border border-border-control bg-field p-2 font-mono text-xs text-ink focus:border-border-brand focus:outline-none"
                    spellCheck={false}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Button variant="primary" loading={running} onClick={() => void runTool()}>
                    <PlayIcon className="size-3.5" aria-hidden />
                    Run tool
                  </Button>
                </div>

                {execError ? (
                  <p role="alert" className="text-xs text-bad">
                    {execError}
                  </p>
                ) : null}

                {toolResult ? (
                  <div className="rounded-md border border-border-default bg-surface-75 p-3">
                    <div className="mb-2 flex items-center justify-between text-xs text-foreground-light">
                      <span className="flex items-center gap-1 font-medium">
                        <TerminalSquareIcon className="size-3.5" aria-hidden />
                        {toolResult.isError ? 'Tool error' : 'Result'}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums">{toolResult.durationMs} ms</span>
                      </div>
                    </div>
                    <RawJsonView
                      data={toolResult.structuredContent ?? toolResult.content}
                      copyLabel="Copy tool result"
                      className="max-h-64"
                    />
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-foreground-lighter">Select a tool to inspect and run.</p>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'resources' && activeSource ? (
        <div className="flex flex-col gap-3 rounded-lg border border-border-default bg-surface-100 p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {activeSource.resources.map((r) => (
              <button
                tabIndex={0}
                key={r.uri}
                type="button"
                onClick={() => setResourceUri(r.uri)}
                className="rounded-full border border-border-control bg-control px-2.5 py-1 font-mono text-xs text-ink hover:border-border-control-hover hover:bg-surface-200"
              >
                {r.uri}
              </button>
            ))}
            {activeSource.resourceTemplates.map((tpl) => (
              <button
                tabIndex={0}
                key={tpl.uriTemplate}
                type="button"
                onClick={() => setResourceUri(tpl.uriTemplate)}
                className="rounded-full border border-dashed border-border-control bg-surface-75 px-2.5 py-1 font-mono text-xs text-foreground-light hover:text-ink"
              >
                {tpl.uriTemplate}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              aria-label="MCP resource URI"
              value={resourceUri}
              onChange={(e) => setResourceUri(e.target.value)}
              placeholder="linearbits://learn/progress"
              className="min-w-0 flex-1 rounded-md border border-border-control bg-field px-3 py-1.5 font-mono text-xs text-ink focus:border-border-brand focus:outline-none"
            />
            <Button variant="primary" loading={running} onClick={() => void runResource()}>
              Read resource
            </Button>
          </div>
          {execError ? (
            <p role="alert" className="text-xs text-bad">
              {execError}
            </p>
          ) : null}
          {resourceResult ? (
            <div className="rounded-md border border-border-default bg-surface-75 p-3">
              <div className="mb-1 flex items-center justify-end gap-2 text-xs text-foreground-light">
                <span className="tabular-nums">{resourceResult.durationMs} ms</span>
                <ResultCopyButton
                  text={(Array.isArray(resourceResult.contents) ? resourceResult.contents : [])
                    .map((c) => c.text ?? c.blob ?? '')
                    .join('\n\n')}
                />
              </div>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded border border-border-muted bg-field p-2.5 font-mono text-xs text-ink">
                {(Array.isArray(resourceResult.contents) ? resourceResult.contents : [])
                  .map((c) => c.text ?? c.blob ?? '')
                  .join('\n\n')}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'prompts' && activeSource ? (
        <div className="flex flex-col gap-3 rounded-lg border border-border-default bg-surface-100 p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {activeSource.prompts.map((pr) => (
              <button
                tabIndex={0}
                key={pr.name}
                type="button"
                aria-pressed={activePrompt?.name === pr.name}
                onClick={() => {
                  runSeq.current += 1;
                  setRunning(false);
                  setSelectedPrompt(pr.name);
                  setPromptArgs({});
                  setPromptResult(null);
                }}
                className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                  activePrompt?.name === pr.name
                    ? 'border-border-brand bg-brand-200/40 font-medium text-ink'
                    : 'border-border-control bg-control text-foreground-light hover:text-ink'
                }`}
              >
                {pr.name}
              </button>
            ))}
          </div>
          {activePrompt ? (
            <>
              <p className="text-xs text-foreground-light">{activePrompt.description}</p>
              {activePrompt.arguments?.map((arg) => (
                <div key={arg.name} className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-foreground-light">
                    {arg.name} {arg.required ? '(required)' : '(optional)'}
                  </label>
                  <input
                    type="text"
                    aria-label={`${arg.name} ${arg.required ? '(required)' : '(optional)'}`}
                    value={promptArgs[arg.name] ?? ''}
                    onChange={(e) =>
                      setPromptArgs((prev) => ({ ...prev, [arg.name]: e.target.value }))
                    }
                    placeholder={arg.description ?? ''}
                    className="rounded-md border border-border-control bg-field px-3 py-1.5 text-xs text-ink focus:border-border-brand focus:outline-none"
                  />
                </div>
              ))}
              <div>
                <Button variant="primary" loading={running} onClick={() => void runPrompt()}>
                  Render prompt
                </Button>
              </div>
              {execError ? (
                <p role="alert" className="text-xs text-bad">
                  {execError}
                </p>
              ) : null}
              {promptResult ? (
                <div className="rounded-md border border-border-default bg-surface-75 p-3">
                  <div className="mb-1 flex items-center justify-end gap-2 text-xs text-foreground-light">
                    <span className="tabular-nums">{promptResult.durationMs} ms</span>
                    <ResultCopyButton text={promptResult.text} />
                  </div>
                  <p className="whitespace-pre-wrap text-xs text-ink">{promptResult.text}</p>
                </div>
              ) : null}
            </>
          ) : (
            <p className="text-xs text-foreground-lighter">No prompts available on this server.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
