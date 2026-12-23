import {
  BracesIcon,
  BriefcaseIcon,
  TriangleAlertIcon,
  ListChecksIcon,
  NotebookTabsIcon,
  RulerIcon,
  SigmaIcon,
  TargetIcon,
  type LucideIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { cn } from '@/lib/utils/cn';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ProblemBriefPoint, ProblemBriefPointKind } from '@/content/problemBriefs';
import type { Item } from '@/content/types';
import { tokenizeBriefEquation, type BriefEquationToken } from '@/content/problemBriefStructure';
import { formatJsonDisplay, looksLikeJson } from '@/lib/utils/formatJsonDisplay';
import { Tooltip } from '@linearbits/design/components';
import type { CSSProperties, ReactNode } from 'react';
import {
  isFormulaLikeBriefText,
  markKey,
  seedKeysForBriefPoints,
} from '@/lib/problem/briefGuidedTerms';
import { useAuthOptional } from '@/platform/session/authContext';
import { useBriefGuidedMarks, useBriefGuidedMode } from '@/store/user-prefs/briefGuidedPrefs';
import { deriveCoachHighlightKeys, useCoachHighlights } from '@/store/user-prefs/coachHighlights';
import { BriefGuidedHint } from './BriefGuidedHint';
import { BriefGuidedText } from './BriefGuidedText';
import { ExampleIoMiniCanvas, type ExampleIoPort } from './ExampleIoMiniCanvas';
import { splitIoLines, tokenizeIoValue, type IoToken } from './exampleIoTokens';
import { ProblemBoundChip } from './ProblemBoundPopover';
import { RecipeRecallMiniCanvas } from './RecipeRecallMiniCanvas';
import { useSelectedAlternativeVariant } from './useSelectedAlternativeVariant';

const POINT_ICONS: Readonly<Record<ProblemBriefPointKind, LucideIcon>> = {
  description: TargetIcon,
  constraints: RulerIcon,
  notes: NotebookTabsIcon,
  equation: SigmaIcon,
  recipe: ListChecksIcon,
  pitfall: TriangleAlertIcon,
  applications: BriefcaseIcon,
};

function constraintItems(point: ProblemBriefPoint): string[] {
  if (point.items?.length) {
    return point.items.map((item) => item.trim()).filter(Boolean);
  }
  return (point.text || '')
    .split(/\s*[·|]\s*|\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function BriefConstraints({
  point,
  pointIndex,
  guided,
  marks,
  onToggle,
  seedKeys,
  coachKeys,
}: {
  point: ProblemBriefPoint;
  pointIndex: number;
  guided: boolean;
  marks: ReadonlySet<string>;
  onToggle: (key: string) => void;
  seedKeys?: ReadonlySet<string>;
  coachKeys?: ReadonlySet<string>;
}) {
  const items = constraintItems(point);
  if (items.length === 0) return null;
  return (
    <ul className="problem-brief-bounds" aria-label="Input bounds">
      {items.map((item, chipIndex) => (
        <ProblemBoundChip
          key={`${chipIndex}:${item}`}
          constraint={item}
          allConstraints={items}
          className="problem-brief-bounds__chip"
          hasInteractiveChild={guided}
        >
          {guided || coachKeys?.has(markKey(pointIndex, chipIndex)) ? (
            <BriefGuidedText
              text={item}
              pointIndex={pointIndex}
              guided={guided}
              marks={marks}
              onToggle={onToggle}
              asChip
              chipIndex={chipIndex}
              {...(seedKeys ? { seedKeys } : {})}
              {...(coachKeys ? { coachKeys } : {})}
              className="problem-brief-bounds__guided"
            />
          ) : (
            <code>{item}</code>
          )}
        </ProblemBoundChip>
      ))}
    </ul>
  );
}

function BriefEquation({ text }: { text: string }) {
  const tokens = tokenizeBriefEquation(text);
  return (
    <code className="problem-brief-timeline__code problem-brief-timeline__code--equation">
      {tokens.map((token, index) => (
        <BriefEquationTokenSpan key={`${index}-${token.kind}-${token.value}`} token={token} />
      ))}
    </code>
  );
}

function BriefEquationTokenSpan({ token }: { token: BriefEquationToken }) {
  if (token.kind === 'text') return token.value;
  return (
    <span className={`problem-brief-eq__${token.kind}`} data-eq-kind={token.kind}>
      {token.value}
    </span>
  );
}

function isPlainPrimitive(value: unknown): boolean {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

function parseCaseScalar(value: string): string | number | boolean | null | object | unknown[] {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (lower === 'null') return null;
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (looksLikeJson(trimmed)) {
    try {
      // JSON-shaped text parses to an object or array.
      return parseJsonLike(trimmed) as object | unknown[];
    } catch {
      return value;
    }
  }
  return trimmed;
}

function parseShorthandPair(
  chunk: string,
): [string, string | number | boolean | null | object | unknown[]] | null {
  const match = chunk.match(/^\s*([A-Za-z_][\w-]*)\s*(?:=|:)\s*(.+)\s*$/);
  if (!match) return null;
  return [match[1] ?? '', parseCaseScalar(match[2] ?? '')];
}

/**
 * Split shorthand fields on `·` at bracket depth 0 only. Inside a tree array
 * (`[1,2,3,·,5,·,4]`) `·` is an empty slot; splitting there rendered
 * `"[1,2,3,"`, `,5,` and `,4]` as three broken rows.
 */
function splitTopLevelDots(value: string): string[] {
  const segments: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === '[' || char === '{' || char === '(') depth += 1;
    else if (char === ']' || char === '}' || char === ')') depth = Math.max(0, depth - 1);
    else if (char === '·' && depth === 0) {
      segments.push(value.slice(start, index));
      start = index + 1;
    }
  }
  segments.push(value.slice(start));
  return segments;
}

/** A bare `·` or `_` slot inside an array: briefs write tree nulls and padding that way. */
const EMPTY_SLOT = /(?<=[[,]\s*)[·_](?=\s*[,\]])/g;

/** JSON.parse, retried once with empty array slots read as null. */
function parseJsonLike(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    const filled = text.replace(EMPTY_SLOT, 'null');
    if (filled === text) throw error;
    return JSON.parse(filled);
  }
}

function parseShorthandCaseValue(value: string): Record<string, unknown> | null {
  const segments = splitTopLevelDots(value)
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (segments.length < 2) return null;

  const parsed: Record<string, unknown> = {};
  let hasExtra = false;
  let noteIndex = 1;

  segments.forEach((segment, index) => {
    const pair = parseShorthandPair(segment);
    if (pair) {
      parsed[pair[0]] = pair[1];
      return;
    }

    if (index === 0) {
      parsed.input = parseCaseScalar(segment);
    } else {
      const key = `note${noteIndex > 1 ? `_${noteIndex}` : ''}`;
      parsed[key] = parseCaseScalar(segment);
      hasExtra = true;
      noteIndex += 1;
    }
  });

  if (Object.keys(parsed).length === 1 && !hasExtra) return null;
  return parsed;
}

function normalizeCaseValue(value: unknown): unknown {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const shorthand = parseShorthandCaseValue(trimmed);
    if (shorthand) return shorthand;
    if (looksLikeJson(trimmed)) {
      try {
        return parseJsonLike(trimmed);
      } catch {
        return value;
      }
    }
  }
  return value;
}

/** Covers all current problem sample arrays (max len 11) with headroom. */
const DENSE_ARRAY_MAX_LEN = 16;
const DENSE_ARRAY_MAX_CHARS = 180;

function denseValue(value: unknown): string | null {
  const resolved = normalizeCaseValue(value);

  if (typeof resolved === 'string') {
    const trimmed = resolved.trim();
    if (!trimmed) return '""';
    if (trimmed.length > 110) return null;
    if (looksLikeJson(trimmed)) return null;
    return trimmed;
  }
  if (isPlainPrimitive(resolved)) {
    return String(resolved);
  }
  if (Array.isArray(resolved)) {
    if (resolved.length === 0) return '[]';
    if (resolved.length <= DENSE_ARRAY_MAX_LEN && resolved.every(isPlainPrimitive)) {
      const text = `[${resolved.map((v) => (typeof v === 'string' ? v : String(v))).join(', ')}]`;
      return text.length <= DENSE_ARRAY_MAX_CHARS ? text : null;
    }
    return null;
  }
  if (resolved && typeof resolved === 'object') {
    const entries = Object.entries(resolved as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    if (entries.length <= 4 && entries.every(([, v]) => isPlainPrimitive(v))) {
      // Values only — no param names in the compact IO surface.
      const text = entries.map(([, v]) => String(v)).join(' · ');
      return text.length <= 140 ? text : null;
    }
  }
  return null;
}

function isReadableExpression(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.length > 170) return false;
  if (looksLikeJson(trimmed)) return false;
  if (!/[=+\-*/%<>!|]/.test(trimmed)) return false;
  if (/["'`{}\n]/.test(trimmed)) return false;

  if (trimmed.length > 3 && /^[A-Z_][A-Z0-9_\s]*$/.test(trimmed)) return false;
  if (/\b(?:if|for|while|return|function|class|while|const|let|var)\b/i.test(trimmed)) return false;

  return /^[A-Za-z0-9_+\-*/()[\]^=<>!.\s:%;|,?]+$/.test(trimmed);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

function isCompactRecord(value: unknown): value is Record<string, unknown> {
  if (!isPlainRecord(value)) return false;
  const entries = Object.entries(value);
  if (entries.length === 0 || entries.length > 7) return false;

  return entries.every(([, entryValue]) => {
    if (entryValue == null) return true;
    if (isPlainPrimitive(entryValue)) return true;
    if (Array.isArray(entryValue)) {
      // Align with denseValue so all plain param arrays stay field-style, not JSON.
      return denseValue(entryValue) != null;
    }
    if (typeof entryValue === 'string') {
      const trimmed = entryValue.trim();
      return trimmed.length <= 110 && !looksLikeJson(trimmed);
    }
    return false;
  });
}

function isCompactArray(value: unknown): value is unknown[] {
  if (!Array.isArray(value)) return false;
  if (value.length === 0 || value.length > DENSE_ARRAY_MAX_LEN) return false;
  return value.every((entry) => {
    if (entry == null) return true;
    if (isPlainPrimitive(entry)) return true;
    if (Array.isArray(entry)) {
      return entry.length <= DENSE_ARRAY_MAX_LEN && entry.every(isPlainPrimitive);
    }
    if (typeof entry === 'object') {
      const nested = entry as Record<string, unknown>;
      return Object.values(nested).every((v) => isPlainPrimitive(v));
    }
    return false;
  });
}

type IoKind = 'input' | 'output';
type IoFormat = 'auto' | 'pretty' | 'compact';

const NUMERIC_TEXT = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;

function compactJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? String(value);
  if (Array.isArray(value)) return `[${value.map(compactJson).join(', ')}]`;
  const entries = Object.entries(value as Record<string, unknown>);
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}: ${compactJson(entry)}`).join(', ')}}`;
}

function safeCompactJson(value: unknown): string {
  try {
    return compactJson(value);
  } catch {
    return String(value);
  }
}

/** A one-field record pretty-prints to three lines: braces around the same value. */
const PRETTY_MIN_LINES = 4;

/** Pretty-printing only earns a toggle when it adds structure — a flat `[1, 2]` gains nothing. */
function canPrettify(resolved: unknown): boolean {
  if (!Array.isArray(resolved) && !isPlainRecord(resolved)) return false;
  return formatJsonDisplay(resolved).split('\n').length >= PRETTY_MIN_LINES;
}

/** Values the dense surface cannot lay out as lines open pretty-printed. */
function prettyByDefault(resolved: unknown): boolean {
  if (!canPrettify(resolved)) return false;
  return !isCompactRecord(resolved) && denseValue(resolved) == null && !isCompactArray(resolved);
}

function resolvePretty(format: IoFormat, resolved: unknown): boolean {
  if (format === 'auto') return prettyByDefault(resolved);
  return format === 'pretty';
}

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
        // Indentation becomes a hanging indent, so a wrapped row stays under its own level.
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

/** One dense value. Code is lexed whole; prose answers only light their numbers. */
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
  // Prefer a single dense line ([0, 1], "quick · 4 · true") before row expansion.
  const line = denseValue(resolved);
  if (line != null) {
    return <IoValueLine kind={kind} value={resolved} text={line} />;
  }
  if (isCompactArray(resolved)) {
    return <IoValueRows kind={kind} values={resolved} />;
  }
  // Compact layout of a big value: one wrapping line, printed whole.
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

/** Reusable input/output renderer shared by problem examples in the learner surface. */
type ProblemCaseIoProps = {
  input?: unknown;
  output?: unknown;
  /** Description of the output for the solo case; per-case notes live on `cases`. */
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

  // Tab ids must be unique per instance: several case canvases can share a page.
  const idBase = useId();
  const [localSelectedId, setLocalSelectedId] = useState(cases[0]?.id ?? 'solo');
  // The learner's format choice sticks across tabs; 'auto' lets each value decide.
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

export function BriefStatements({
  points = [],
  itemId,
  item,
}: {
  points?: readonly ProblemBriefPoint[];
  /** When set, enables Guided mode (scratch-circle important words). */
  itemId?: string;
  item?: Item;
}) {
  const [guided] = useBriefGuidedMode();
  const auth = useAuthOptional();
  const accountId =
    auth && !auth.loading && !auth.authUnavailable && !auth.isAnonymous && !auth.impersonating
      ? (auth.profile?.id ?? auth.userId ?? '')
      : '';
  const coach = useCoachHighlights(
    accountId,
    item?.id === itemId ? (itemId ?? '') : '',
    item?.contentVersion ?? '',
  );
  const { marks, touched, canUndo, toggleMark, undoLastMark, seedMarks } = useBriefGuidedMarks(
    itemId ?? '',
  );

  const seedKeys = useMemo(() => (itemId ? seedKeysForBriefPoints(points) : []), [itemId, points]);

  useEffect(() => {
    if (!itemId || !guided || touched) return;
    seedMarks(seedKeys);
  }, [guided, itemId, seedKeys, seedMarks, touched]);

  const seedKeySet = useMemo(() => new Set(seedKeys), [seedKeys]);
  const coachKeys = useMemo(
    () => (coach.visible ? deriveCoachHighlightKeys(points, coach.terms) : new Set<string>()),
    [coach.visible, coach.terms, points],
  );

  if (points.length === 0) return null;

  const canGuide = !!itemId;
  const markCount = marks.size;
  const recipeIndex = points.findIndex((point) => point.kind === 'recipe');
  const notesIndex = points.findIndex((point) => point.kind === 'notes');
  const pairNotesWithRecipe = notesIndex >= 0 && recipeIndex >= 0;

  const renderPoint = (point: ProblemBriefPoint, index: number) => {
    const Icon = POINT_ICONS[point.kind];
    const asRecipe = point.kind === 'recipe';
    const asEquation = point.kind === 'equation';
    const asConstraints = point.kind === 'constraints';
    const asCode =
      !asRecipe &&
      !asConstraints &&
      (point.code || asEquation || isFormulaLikeBriefText(point.text));
    return (
      <>
        <span className="problem-brief-timeline__marker" aria-hidden>
          <Icon strokeWidth={2} />
        </span>
        <div className="problem-brief-timeline__body">
          <span className="problem-brief-timeline__label">{point.label}</span>
          {asRecipe ? (
            <RecipeRecallMiniCanvas recipe={point.text} />
          ) : asConstraints ? (
            <BriefConstraints
              point={point}
              pointIndex={index}
              guided={canGuide && guided}
              marks={marks}
              onToggle={toggleMark}
              seedKeys={seedKeySet}
              coachKeys={coachKeys}
            />
          ) : asEquation ? (
            <BriefEquation text={point.text} />
          ) : asCode ? (
            <code className="problem-brief-timeline__code">{point.text}</code>
          ) : (
            <BriefGuidedText
              text={point.text}
              pointIndex={index}
              guided={canGuide && guided}
              marks={marks}
              onToggle={toggleMark}
              className="problem-brief-timeline__text"
              pictographSize={point.kind === 'description' ? 'lg' : 'md'}
              seedKeys={seedKeySet}
              coachKeys={coachKeys}
            />
          )}
        </div>
      </>
    );
  };

  return (
    <div
      className="problem-brief-guided nodrag nopan nowheel"
      data-guided={canGuide && guided ? 'true' : undefined}
      data-coach-highlights={coachKeys.size > 0 ? 'true' : undefined}
      onKeyDown={(e) => {
        if (!canGuide || !guided || !canUndo) return;
        const mod = e.metaKey || e.ctrlKey;
        if (!mod || e.key.toLowerCase() !== 'z' || e.shiftKey || e.altKey) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('input, textarea, [contenteditable="true"]')) return;
        e.preventDefault();
        undoLastMark();
      }}
    >
      {canGuide ? <BriefGuidedHint /> : null}
      {canGuide && guided ? (
        <span className="problem-brief-guided__live" aria-live="polite">
          {markCount === 0
            ? 'No words circled'
            : markCount === 1
              ? '1 word circled'
              : `${countLabel(markCount, 'word')} circled`}
        </span>
      ) : null}
      <ol className="problem-brief-timeline" aria-label="Problem brief">
        {points.flatMap((point, index) => {
          if (pairNotesWithRecipe && index === recipeIndex) return [];

          if (pairNotesWithRecipe && index === notesIndex) {
            const recipe = points[recipeIndex]!;
            return [
              <li
                key={`notes-recipe:${index}:${recipeIndex}`}
                className="problem-brief-timeline__item problem-brief-timeline__item--pair"
                data-brief-kind="notes-recipe"
              >
                <div
                  className="problem-brief-timeline__pair"
                  role="group"
                  aria-label="Notes and Remember"
                >
                  <div className="problem-brief-timeline__pair-col" data-brief-kind="notes">
                    {renderPoint(point, index)}
                  </div>
                  <div className="problem-brief-timeline__pair-col" data-brief-kind="recipe">
                    {renderPoint(recipe, recipeIndex)}
                  </div>
                </div>
              </li>,
            ];
          }

          return [
            <li
              key={`${point.kind}:${index}:${point.text.slice(0, 64)}`}
              className="problem-brief-timeline__item"
              data-brief-kind={point.kind}
            >
              {renderPoint(point, index)}
            </li>,
          ];
        })}
      </ol>
    </div>
  );
}
