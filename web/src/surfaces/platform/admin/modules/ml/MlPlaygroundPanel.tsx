import { chordHint } from '@/lib/utils/keyboard';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PlayIcon, RotateCcwIcon } from 'lucide-react';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
import { cn } from '@linearbits/shared/ui/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import {
  btnCls,
  Field,
  inputCls,
  LoadingLine,
  primaryBtnCls,
} from '@admin/shell/forms/adminFormUi';
import { predictMl } from './mlLabApi';
import { MlChip, MlUnavailable } from './mlLabUi';
import { ML_MODULES, mlModuleSpec } from './mlModules';
import { MlResultView } from './MlResultView';

type RunState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'invalid'; error: string }
  | { status: 'error'; error: string; httpStatus: number }
  | { status: 'unavailable'; reason: string }
  | { status: 'done'; module: string; result: unknown; ms: number };

const GROUPS = [...new Set(ML_MODULES.map((spec) => spec.group))];

function sampleText(module: string): string {
  return JSON.stringify(mlModuleSpec(module)?.sample() ?? {}, null, 2);
}

/** The Playground's module, defaulting to the first available endpoint for an unknown `?module=`. */
export function parsePlaygroundModule(value: string | null): string {
  return value && mlModuleSpec(value) ? value : ML_MODULES[0]!.id;
}

export function MlPlaygroundPanel({
  module,
  onModuleChange,
}: {
  module: string;
  onModuleChange: (module: string) => void;
}) {
  const spec = mlModuleSpec(module) ?? ML_MODULES[0]!;
  const [payload, setPayload] = useState(() => sampleText(spec.id));
  const [run, setRun] = useState<RunState>({ status: 'idle' });
  const req = useLatestRequest();
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setPayload(sampleText(spec.id));
    setRun({ status: 'idle' });
    // Retire the in-flight run so its aborted answer cannot land on the new endpoint.
    req.begin();
    abortRef.current?.abort();
  }, [spec.id, req]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const execute = () => {
    let body: unknown;
    try {
      body = JSON.parse(payload);
    } catch (error) {
      setRun({
        status: 'invalid',
        error: `Payload is not valid JSON: ${error instanceof Error ? error.message : 'parse error'}`,
      });
      return;
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      setRun({ status: 'invalid', error: 'Payload must be a JSON object.' });
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const id = req.begin();
    const started = performance.now();
    setRun({ status: 'running' });
    void predictMl(spec.id, body, controller.signal).then((res) => {
      if (!req.isLatest(id)) return;
      if (!res.ok) {
        setRun({ status: 'error', error: res.error, httpStatus: res.status });
      } else if (!res.data.available) {
        setRun({ status: 'unavailable', reason: res.data.reason });
      } else {
        setRun({
          status: 'done',
          module: spec.id,
          result: res.data.result,
          ms: Math.round(performance.now() - started),
        });
      }
    });
  };

  const json = useMemo(
    () => (run.status === 'done' ? JSON.stringify(run.result, null, 2) : ''),
    [run],
  );

  return (
    <div className="grid min-h-0 flex-1 gap-3 overflow-auto p-3 xl:grid-cols-[minmax(20rem,26rem)_1fr]">
      <section className="space-y-2" aria-label="Request">
        <Field label="Endpoint">
          <select
            className={inputCls}
            value={spec.id}
            onChange={(event) => onModuleChange(event.target.value)}
          >
            {GROUPS.map((group) => (
              <optgroup key={group} label={group}>
                {ML_MODULES.filter((m) => m.group === group).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.id})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <p className="text-[11px] leading-4 text-ink3">{spec.summary}</p>
        <Field label="Payload (JSON)" hint="Prefilled with this endpoint's sample; edit freely.">
          <textarea
            className={cn(inputCls, 'min-h-72 resize-y font-mono text-[11px] leading-4')}
            spellCheck={false}
            value={payload}
            onChange={(event) => setPayload(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault();
                execute();
              }
            }}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            className={primaryBtnCls}
            onClick={execute}
            disabled={run.status === 'running'}
          >
            <PlayIcon className="h-3.5 w-3.5" aria-hidden="true" /> Run {spec.id}
          </button>
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={() => {
              setPayload(sampleText(spec.id));
              setRun({ status: 'idle' });
              req.begin();
              abortRef.current?.abort();
            }}
          >
            <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden="true" /> Reset sample
          </button>
          <span className="text-[10px] text-ink3">{chordHint('⌘↵')} runs</span>
        </div>
      </section>

      <section className="min-w-0 space-y-2" aria-label="Response" aria-live="polite">
        {run.status === 'idle' ? (
          <p className="rounded-lg border border-dashed border-edge px-3 py-6 text-center text-xs text-ink3">
            Run the endpoint to see the result.
          </p>
        ) : null}
        {run.status === 'running' ? <LoadingLine>Running {spec.id}…</LoadingLine> : null}
        {run.status === 'invalid' ? (
          <p role="alert" className="text-xs text-bad">
            {run.error}
          </p>
        ) : null}
        {run.status === 'error' ? (
          run.httpStatus === 403 || run.httpStatus === 404 ? (
            <MlUnavailable reason={run.error} httpStatus={run.httpStatus} />
          ) : (
            <p role="alert" className="text-xs text-bad">
              {run.httpStatus === 422
                ? `The endpoint rejected the payload: ${run.error}`
                : run.error}
            </p>
          )
        ) : null}
        {run.status === 'unavailable' ? <MlUnavailable reason={run.reason} /> : null}
        {run.status === 'done' ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink3">
              <MlChip tone="good">answered</MlChip>
              <span className="font-mono">{run.module}</span>
              <span className="tabular-nums">{run.ms.toLocaleString()} ms</span>
            </div>
            <div className="grid gap-3 2xl:grid-cols-2">
              <MlResultView module={run.module} result={run.result} />
              <div aria-label="Raw JSON response">
                <CodeBlock
                  code={json}
                  language="json"
                  preClassName="max-h-[32rem] overflow-auto p-2 text-[11px] leading-4"
                />
              </div>
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}
