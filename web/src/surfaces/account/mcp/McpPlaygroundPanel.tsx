import { useEffect, useEffectEvent, useRef, useMemo, useState } from 'react';
import { Check, Copy, Loader2, Play, RefreshCw, TerminalSquare } from 'lucide-react';
import { Button } from '@/components/shared/formControls';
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
        <Check className="size-3.5" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
      {copied ? 'Copied' : 'Copy'}
    </Button>
  );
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
  const [execError, setExecError] = useState<string | null>(null);

  const request = useRef<symbol | null>(null);
  const load = () => {
    const id = Symbol();
    request.current = id;

    setLoading(true);
    setError(null);
    getMcpPlaygroundCatalog()
      .then((res) => {
        if (request.current !== id) return;
        setSources(res.sources);
        const current =
          res.sources.find((s) => s.source === selectedSourceId) ?? res.sources[0] ?? null;
        if (current) {
          setSelectedSourceId(current.source);
          if (current.tools.length && !current.tools.some((t) => t.name === selectedTool)) {
            setSelectedTool(current.tools[0]!.name);
          }
          if (current.resources.length && !resourceUri) {
            setResourceUri(current.resources[0]!.uri);
          }
          if (current.prompts.length && !current.prompts.some((p) => p.name === selectedPrompt)) {
            setSelectedPrompt(current.prompts[0]!.name);
          }
        }
      })
      .catch((err) => {
        if (request.current === id)
          setError(err instanceof Error ? err.message : 'Could not load catalog.');
      })
      .finally(() => {
        if (request.current === id) setLoading(false);
      });
  };

  const reload = useEffectEvent(load);
  useEffect(() => {
    reload();
    return () => {
      request.current = null;
    };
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
    setSelectedTool(name);
    setToolResult(null);
    setExecError(null);
    const tool = activeSource?.tools.find((t) => t.name === name);
    const props = tool?.inputSchema?.properties ?? {};
    const template: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(props)) {
      if (v.default !== undefined) template[k] = v.default;
      else if (tool?.inputSchema?.required?.includes(k)) {
        template[k] =
          v.type === 'integer' || v.type === 'number' ? 1 : v.type === 'boolean' ? true : '';
      }
    }
    setArgsText(JSON.stringify(template, null, 2));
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
    setRunning(true);
    try {
      const res = await callMcpPlaygroundTool({
        source: activeSource.source,
        tool: activeTool.name,
        arguments: parsed,
      });
      setToolResult(res);
    } catch (e) {
      setExecError(e instanceof Error ? e.message : 'Tool call failed.');
    } finally {
      setRunning(false);
    }
  };

  const runResource = async () => {
    if (!activeSource || !resourceUri.trim() || running) return;
    setExecError(null);
    setResourceResult(null);
    setRunning(true);
    try {
      const res = await readMcpPlaygroundResource({
        source: activeSource.source,
        uri: resourceUri.trim(),
      });
      setResourceResult(res);
    } catch (e) {
      setExecError(e instanceof Error ? e.message : 'Resource read failed.');
    } finally {
      setRunning(false);
    }
  };

  const runPrompt = async () => {
    if (!activeSource || !activePrompt || running) return;
    setExecError(null);
    setPromptResult(null);
    setRunning(true);
    try {
      const res = await getMcpPlaygroundPrompt({
        source: activeSource.source,
        prompt: activePrompt.name,
        arguments: promptArgs,
      });
      setPromptResult(res);
    } catch (e) {
      setExecError(e instanceof Error ? e.message : 'Prompt render failed.');
    } finally {
      setRunning(false);
    }
  };

  if (loading && sources.length === 0) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-ink2">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Loading MCP Inspector catalog…
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-edge bg-panel2 p-4 text-sm text-ink2">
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
              if (next?.tools[0]) setSelectedTool(next.tools[0].name);
              if (next?.resources[0]) setResourceUri(next.resources[0].uri);
              if (next?.prompts[0]) setSelectedPrompt(next.prompts[0].name);
            }}
            className="rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-xs text-ink"
          >
            {sources.map((src) => (
              <option key={src.source} value={src.source}>
                {src.name} ({src.tools.length} tools · {src.resources.length} resources)
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-edge bg-panel2 p-0.5">
          {(['tools', 'resources', 'prompts'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                setExecError(null);
              }}
              className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                tab === t ? 'bg-panel text-ink shadow-sm' : 'text-ink2 hover:text-ink'
              }`}
            >
              {t}
            </button>
          ))}
          <button
            type="button"
            onClick={load}
            title="Refresh catalog"
            className="ml-1 rounded-md p-1 text-ink2 hover:text-ink"
          >
            <RefreshCw className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>

      {tab === 'tools' && activeSource ? (
        <div className="grid gap-4 md:grid-cols-[minmax(0,220px)_1fr]">
          <div className="flex max-h-80 flex-col gap-1 overflow-auto rounded-xl border border-edge bg-panel2/50 p-2">
            {activeSource.tools.length === 0 ? (
              <p className="p-2 text-xs text-ink3">No tools available.</p>
            ) : (
              activeSource.tools.map((tool) => (
                <button
                  key={tool.name}
                  type="button"
                  onClick={() => handleSelectTool(tool.name)}
                  className={`flex flex-col items-start rounded-lg px-2.5 py-2 text-left text-xs ${
                    activeTool?.name === tool.name
                      ? 'bg-panel font-medium text-ink shadow-sm'
                      : 'text-ink2 hover:bg-panel/60 hover:text-ink'
                  }`}
                >
                  <span className="font-mono text-[11px]">{tool.name}</span>
                  {tool.annotations?.readOnlyHint ? (
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-300">
                      read-only
                    </span>
                  ) : (
                    <span className="text-[10px] text-amber-700 dark:text-amber-300">write</span>
                  )}
                </button>
              ))
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-edge bg-panel p-3.5">
            {activeTool ? (
              <>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-mono text-xs font-semibold text-ink">{activeTool.name}</h4>
                    {activeTool.title ? (
                      <span className="text-xs text-ink2">{activeTool.title}</span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-ink2">{activeTool.description}</p>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-ink2" htmlFor="mcp-pg-args">
                    Arguments (JSON)
                  </label>
                  <textarea
                    id="mcp-pg-args"
                    rows={5}
                    value={argsText}
                    onChange={(e) => setArgsText(e.target.value)}
                    className="w-full rounded-lg border border-edge bg-panel2 p-2 font-mono text-xs text-ink"
                    spellCheck={false}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <Button variant="primary" loading={running} onClick={() => void runTool()}>
                    <Play className="size-3.5" aria-hidden />
                    Run tool
                  </Button>
                </div>

                {execError ? (
                  <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                    {execError}
                  </p>
                ) : null}

                {toolResult ? (
                  <div className="rounded-lg border border-edge bg-panel2 p-3">
                    <div className="mb-2 flex items-center justify-between text-[11px] text-ink2">
                      <span className="flex items-center gap-1 font-medium">
                        <TerminalSquare className="size-3.5" aria-hidden />
                        {toolResult.isError ? 'Tool error' : 'Result'}
                      </span>
                      <div className="flex items-center gap-2">
                        <span>{toolResult.durationMs} ms</span>
                        <ResultCopyButton
                          text={JSON.stringify(
                            toolResult.structuredContent ?? toolResult.content,
                            null,
                            2,
                          )}
                        />
                      </div>
                    </div>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] text-ink">
                      {JSON.stringify(toolResult.structuredContent ?? toolResult.content, null, 2)}
                    </pre>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-xs text-ink3">Select a tool to inspect and run.</p>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'resources' && activeSource ? (
        <div className="flex flex-col gap-3 rounded-xl border border-edge bg-panel p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {activeSource.resources.map((r) => (
              <button
                key={r.uri}
                type="button"
                onClick={() => setResourceUri(r.uri)}
                className="rounded-full border border-edge bg-panel2 px-2.5 py-1 font-mono text-[11px] text-ink hover:bg-panel"
              >
                {r.uri}
              </button>
            ))}
            {activeSource.resourceTemplates.map((tpl) => (
              <button
                key={tpl.uriTemplate}
                type="button"
                onClick={() => setResourceUri(tpl.uriTemplate)}
                className="rounded-full border border-dashed border-edge bg-panel2 px-2.5 py-1 font-mono text-[11px] text-ink2 hover:text-ink"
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
              className="min-w-0 flex-1 rounded-lg border border-edge bg-panel2 px-3 py-1.5 font-mono text-xs text-ink"
            />
            <Button variant="primary" loading={running} onClick={() => void runResource()}>
              Read resource
            </Button>
          </div>
          {execError ? (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {execError}
            </p>
          ) : null}
          {resourceResult ? (
            <div className="rounded-lg border border-edge bg-panel2 p-3">
              <div className="mb-1 flex items-center justify-end gap-2 text-[11px] text-ink2">
                <span>{resourceResult.durationMs} ms</span>
                <ResultCopyButton
                  text={resourceResult.contents.map((c) => c.text ?? c.blob ?? '').join('\n\n')}
                />
              </div>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] text-ink">
                {resourceResult.contents.map((c) => c.text ?? c.blob ?? '').join('\n\n')}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'prompts' && activeSource ? (
        <div className="flex flex-col gap-3 rounded-xl border border-edge bg-panel p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {activeSource.prompts.map((pr) => (
              <button
                key={pr.name}
                type="button"
                onClick={() => {
                  setSelectedPrompt(pr.name);
                  setPromptArgs({});
                  setPromptResult(null);
                }}
                className={`rounded-lg border px-2.5 py-1 text-xs ${
                  activePrompt?.name === pr.name
                    ? 'border-ink bg-panel2 font-medium text-ink'
                    : 'border-edge text-ink2 hover:text-ink'
                }`}
              >
                {pr.name}
              </button>
            ))}
          </div>
          {activePrompt ? (
            <>
              <p className="text-xs text-ink2">{activePrompt.description}</p>
              {activePrompt.arguments?.map((arg) => (
                <div key={arg.name} className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-ink2">
                    {arg.name} {arg.required ? '(required)' : '(optional)'}
                  </label>
                  <input
                    type="text"
                    value={promptArgs[arg.name] ?? ''}
                    onChange={(e) =>
                      setPromptArgs((prev) => ({ ...prev, [arg.name]: e.target.value }))
                    }
                    placeholder={arg.description ?? ''}
                    className="rounded-lg border border-edge bg-panel2 px-3 py-1.5 text-xs text-ink"
                  />
                </div>
              ))}
              <div>
                <Button variant="primary" loading={running} onClick={() => void runPrompt()}>
                  Render prompt
                </Button>
              </div>
              {execError ? (
                <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                  {execError}
                </p>
              ) : null}
              {promptResult ? (
                <div className="rounded-lg border border-edge bg-panel2 p-3">
                  <div className="mb-1 flex items-center justify-end gap-2 text-[11px] text-ink2">
                    <span>{promptResult.durationMs} ms</span>
                    <ResultCopyButton text={promptResult.text} />
                  </div>
                  <p className="whitespace-pre-wrap text-xs text-ink">{promptResult.text}</p>
                </div>
              ) : null}
            </>
          ) : (
            <p className="text-xs text-ink3">No prompts available on this server.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
