import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { BracesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { formatJsonDisplay } from '@/lib/utils/formatJsonDisplay';
import { Tooltip } from '@linearbits/design/components';
import { ExampleIoMiniCanvas, type ExampleIoPort } from './ExampleIoMiniCanvas';
import { splitIoLines, tokenizeIoValue, type IoToken } from './exampleIoTokens';
import { useSelectedAlternativeVariant } from './useSelectedAlternativeVariant';
import {
  NUMERIC_TEXT,
  canPrettify,
  denseValue,
  isCompactArray,
  isCompactRecord,
  isReadableExpression,
  normalizeCaseValue,
  resolvePretty,
  safeCompactJson,
  type IoFormat,
  type IoKind,
} from './problemCaseFormat';

type IoTone = 'code' | 'prose';

function renderIoToken(token: IoToken, index: number, tone: IoTone): ReactNode {
  if (token.kind === 'ws' || token.kind === 'text') return token.text;
  if (tone === 'prose' && token.kind !== 'num' && token.kind !== 'lit') return token.text;
  return (
    <span
      key={index}
      className={`io-tok io-tok--${token.kind}`}
      {...(token.depth !== undefined ? { 'data-depth': token.depth % 3 } : {})}
    >
      {token.text}
    </span>
  );
}

function IoCode({ text, tone, className }: { text: string; tone: IoTone; className?: string }) {
  const tokens = useMemo(() => tokenizeIoValue(text), [text]);
  return (
    <code className={cn('example-io-code', className)} data-tone={tone}>
      {tokens.map((token, index) => renderIoToken(token, index, tone))}
    </code>
  );
}

function IoCodeBlock({ text }: { text: string }) {
  const lines = useMemo(() => splitIoLines(tokenizeIoValue(text)), [text]);
  return (
    <pre
      className="example-io-code example-io-code--block"
      style={{ '--io-gutter-ch': String(lines.length).length } as CSSProperties}
    >
      {lines.map((line, lineIndex) => {
        const lead = line[0]?.kind === 'ws' ? line[0].text.length : 0;
        return (
          <span key={lineIndex} className="example-io-code__line">
            <span className="example-io-code__gutter" aria-hidden>
              {lineIndex + 1}
            </span>
            <span
              className="example-io-code__text"
              style={{ '--io-indent': lead } as CSSProperties}
            >
              {line.map((token, index) => renderIoToken(token, index, 'code'))}
            </span>
          </span>
        );
      })}
    </pre>
  );
}

function IoValueLine({ kind, value, text }: { kind: IoKind; value: unknown; text: string }) {
  const isProse =
    typeof value === 'string' && !NUMERIC_TEXT.test(value.trim()) && !isReadableExpression(value);
  if (isProse && kind === 'input') {
    return (
      <code className="example-io-code example-io-value example-io-value--str" data-tone="string">
        {text}
      </code>
    );
  }
  if (isProse) {
    return <IoCode text={text} tone="prose" className="example-io-value example-io-value--out" />;
  }
  return <IoCode text={text} tone="code" className="example-io-value" />;
}

function IoValueRows({ kind, values }: { kind: IoKind; values: readonly unknown[] }) {
  return (
    <div className="example-io-fields">
      {values.map((entry, index) => {
        const text = denseValue(entry);
        return (
          <div key={index} className="example-io-field example-io-field--value-only">
            {text != null ? (
              <IoValueLine kind={kind} value={normalizeCaseValue(entry)} text={text} />
            ) : (
              <IoCode text={safeCompactJson(entry)} tone="code" className="example-io-value" />
            )}
          </div>
        );
      })}
    </div>
  );
}

function CaseValue({ kind, value, pretty }: { kind: IoKind; value: unknown; pretty: boolean }) {
  if (value === undefined) {
    return <p className="example-io-node__empty">No value</p>;
  }
  if (value === '') {
    return <p className="example-io-node__empty">No output</p>;
  }

  const resolved = normalizeCaseValue(value);
  if (pretty && canPrettify(resolved)) {
    return <IoCodeBlock text={formatJsonDisplay(resolved)} />;
  }
  if (isCompactRecord(resolved)) {
    return <IoValueRows kind={kind} values={Object.values(resolved)} />;
  }
  const line = denseValue(resolved);
  if (line != null) {
    return <IoValueLine kind={kind} value={resolved} text={line} />;
  }
  if (isCompactArray(resolved)) {
    return <IoValueRows kind={kind} values={resolved} />;
  }
  return <IoCode text={safeCompactJson(resolved)} tone="code" className="example-io-value" />;
}

function stopIoEvent(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

function PrettyToggle({
  kind,
  pretty,
  onToggle,
}: {
  kind: IoKind;
  pretty: boolean;
  onToggle: () => void;
}) {
  return (
    <Tooltip label={pretty ? `Show ${kind} on one line` : `Pretty-print ${kind}`} side="left">
      <button
        tabIndex={0}
        type="button"
        className={cn('example-io-node__tool nodrag nopan', pretty && 'example-io-node__tool--on')}
        aria-label={`Pretty-print ${kind}`}
        aria-pressed={pretty}
        onPointerDown={stopIoEvent}
        onClick={(event) => {
          stopIoEvent(event);
          onToggle();
        }}
      >
        <BracesIcon className="example-io-node__copy-icon" strokeWidth={2.4} aria-hidden />
      </button>
    </Tooltip>
  );
}

function InputCaseTabs({
  cases,
  selectedId,
  onSelect,
  idBase,
}: {
  cases: readonly ProblemCaseIoCase[];
  selectedId: string;
  onSelect: (id: string) => void;
  idBase: string;
}) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const focusCase = (index: number) => {
    const entry = cases[index];
    if (!entry) return;
    tabRefs.current[index]?.focus();
    onSelect(entry.id);
  };

  return (
    <div
      className="example-io-tabs nodrag nopan"
      role="tablist"
      aria-orientation="vertical"
      aria-label="Example cases"
      onPointerDown={stopIoEvent}
      onMouseDown={stopIoEvent}
    >
      {cases.map((entry, index) => {
        const active = entry.id === selectedId;
        return (
          <button
            key={entry.id}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            type="button"
            role="tab"
            id={`${idBase}-tab-${index}`}
            aria-selected={active}
            aria-controls={`${idBase}-panel`}
            aria-label={entry.label ?? `Case ${index + 1}`}
            tabIndex={active ? 0 : -1}
            className={cn('example-io-tab nodrag nopan', active && 'example-io-tab--active')}
            onPointerDown={stopIoEvent}
            onClick={(event) => {
              stopIoEvent(event);
              onSelect(entry.id);
            }}
            onKeyDown={(event) => {
              const last = cases.length - 1;
              const next =
                event.key === 'ArrowDown' || event.key === 'ArrowRight'
                  ? (index + 1) % cases.length
                  : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
                    ? (index - 1 + cases.length) % cases.length
                    : event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? last
                        : -1;
              if (next < 0 || event.altKey) return;
              event.preventDefault();
              focusCase(next);
            }}
          >
            <span className="example-io-tab__num">{index + 1}</span>
          </button>
        );
      })}
    </div>
  );
}

export type ProblemCaseIoCase = {
  id: string;
  input: unknown;
  output?: unknown;
  label?: string;
  /** Plain-language description of the output, shown under the value. */
  note?: string;
};

type ProblemCaseIoProps = {
  input?: unknown;
  output?: unknown;
  note?: string | undefined;
  label?: string | undefined;
  cases?: readonly ProblemCaseIoCase[];
  selectedId?: string;
  onSelectCase?: (id: string) => void;
  showOutputWhenMissing?: boolean;
};

export function ProblemCaseIo({
  input,
  output,
  note,
  cases: casesProp,
  selectedId: selectedIdProp,
  onSelectCase,
  showOutputWhenMissing = true,
}: ProblemCaseIoProps) {
  const cases = useMemo<ProblemCaseIoCase[]>(() => {
    if (casesProp && casesProp.length > 0) return [...casesProp];
    return [
      {
        id: 'solo',
        input,
        ...(output !== undefined ? { output } : {}),
        ...(note ? { note } : {}),
      },
    ];
  }, [casesProp, input, note, output]);

  const idBase = useId();
  const [localSelectedId, setLocalSelectedId] = useState(cases[0]?.id ?? 'solo');
  const [inputFormat, setInputFormat] = useState<IoFormat>('auto');
  const [outputFormat, setOutputFormat] = useState<IoFormat>('auto');
  const selectedId =
    (selectedIdProp && cases.some((entry) => entry.id === selectedIdProp)
      ? selectedIdProp
      : null) ??
    (cases.some((entry) => entry.id === localSelectedId) ? localSelectedId : null) ??
    cases[0]?.id ??
    'solo';
  const selectedIndex = Math.max(
    0,
    cases.findIndex((entry) => entry.id === selectedId),
  );
  const selected = cases[selectedIndex];
  const multi = cases.length > 1;
  const alternativeSelected = !!useSelectedAlternativeVariant();

  useEffect(() => {
    if (selectedIdProp) return;
    if (!cases.some((entry) => entry.id === localSelectedId) && cases[0]) {
      setLocalSelectedId(cases[0].id);
    }
  }, [cases, localSelectedId, selectedIdProp]);

  const selectCase = useCallback(
    (id: string) => {
      if (onSelectCase) onSelectCase(id);
      else setLocalSelectedId(id);
    },
    [onSelectCase],
  );

  const ports = useMemo(() => {
    if (!selected) return [] as ExampleIoPort[];

    const inputResolved = normalizeCaseValue(selected.input);
    const inputPretty = resolvePretty(inputFormat, inputResolved);

    const next: ExampleIoPort[] = [
      {
        id: 'input',
        kind: 'input',
        label: 'Input',
        value: selected.input,
        body: <CaseValue kind="input" value={selected.input} pretty={inputPretty} />,
        bodyKey: selectedId,
        ...(canPrettify(inputResolved)
          ? {
              actions: (
                <PrettyToggle
                  kind="input"
                  pretty={inputPretty}
                  onToggle={() => setInputFormat(inputPretty ? 'compact' : 'pretty')}
                />
              ),
            }
          : {}),
        ...(multi
          ? {
              strip: (
                <InputCaseTabs
                  cases={cases}
                  selectedId={selectedId}
                  onSelect={selectCase}
                  idBase={idBase}
                />
              ),
              panel: { id: `${idBase}-panel`, labelledBy: `${idBase}-tab-${selectedIndex}` },
            }
          : {}),
      },
    ];

    const description = selected.note?.trim();

    if (selected.output !== undefined) {
      const outputResolved = normalizeCaseValue(selected.output);
      const outputPretty = resolvePretty(outputFormat, outputResolved);
      next.push({
        id: 'output',
        kind: 'output',
        label: 'Output',
        value: selected.output,
        bodyKey: selectedId,
        body: (
          <>
            <CaseValue kind="output" value={selected.output} pretty={outputPretty} />
            {description ? (
              <p className="example-io-node__note">
                {alternativeSelected ? <strong>Reference walkthrough: </strong> : null}
                {description}
              </p>
            ) : null}
          </>
        ),
        ...(canPrettify(outputResolved)
          ? {
              actions: (
                <PrettyToggle
                  kind="output"
                  pretty={outputPretty}
                  onToggle={() => setOutputFormat(outputPretty ? 'compact' : 'pretty')}
                />
              ),
            }
          : {}),
      });
    } else if (showOutputWhenMissing) {
      next.push({
        id: 'output',
        kind: 'output',
        label: 'Output',
        value: '',
        missingLabel: 'No expected output',
      });
    }

    return next;
  }, [
    alternativeSelected,
    cases,
    idBase,
    inputFormat,
    multi,
    outputFormat,
    selectCase,
    selected,
    selectedId,
    selectedIndex,
    showOutputWhenMissing,
  ]);

  return (
    <div className="problem-io" role="group" aria-label="Example input/output">
      <ExampleIoMiniCanvas ports={ports} latchKey={selectedId} />
    </div>
  );
}
