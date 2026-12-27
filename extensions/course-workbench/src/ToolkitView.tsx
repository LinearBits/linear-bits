import { useCallback, useId, useMemo, useRef, useState, type ReactElement } from 'react';
import {
  ArrowLeftIcon,
  ArrowLeftRightIcon,
  ArrowRightIcon,
  BookMarkedIcon,
  Building2Icon,
  CpuIcon,
  GitBranchIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SlidersHorizontalIcon,
  StethoscopeIcon,
  Table2Icon,
  type LucideIcon,
} from 'lucide-react';
import { usePlatformHost, type CourseStudyToolkit } from '@linearbits/sdk';
import { Badge, Button, cn, focusRing, useModuleScreen } from '@linearbits/sdk/ui';
import { CalculatorTool } from './CalculatorTool';
import { FieldSelect } from './controls';
import { countOf } from './format';
import { ClinicTool, DecisionTreeTool, MemoryTool } from './interactiveTools';
import { readUrlParam, replaceUrlParams, useHeadingLevel, usePref } from './layout';
import { ComparisonTool, IdiomsTool, ReferenceDeckView, ScenariosTool } from './referenceTools';
import { NotReady, StudyBoundary } from './studyUi';
import { useLoad } from './useLoad';

type ToolKind =
  | 'decision'
  | 'calculator'
  | 'comparison'
  | 'idioms'
  | 'memory'
  | 'clinic'
  | 'reference'
  | 'scenarios';

/** Metadata for each kind of tool: picker prefix, rail heading, and icon. */
const KINDS: Readonly<
  Record<ToolKind, { readonly prefix: string; readonly heading: string; readonly icon: LucideIcon }>
> = {
  decision: { prefix: 'Decision tree', heading: 'Decision tree', icon: GitBranchIcon },
  calculator: { prefix: 'Calculator', heading: 'Calculators', icon: SlidersHorizontalIcon },
  comparison: { prefix: 'Comparison', heading: 'Comparisons', icon: Table2Icon },
  idioms: { prefix: 'Idioms', heading: 'Idioms', icon: ArrowLeftRightIcon },
  memory: { prefix: 'Memory inspector', heading: 'Memory inspectors', icon: CpuIcon },
  clinic: { prefix: 'Refactor clinic', heading: 'Refactor clinics', icon: StethoscopeIcon },
  reference: { prefix: 'Reference', heading: 'Reference', icon: BookMarkedIcon },
  scenarios: { prefix: 'Real-world', heading: 'Real-world', icon: Building2Icon },
};

const TOOL_RAIL_KEY = 'pref.tool-rail';

interface ToolEntry {
  readonly key: string;
  readonly kind: ToolKind;
  readonly title: string;
  readonly label: string;
  readonly summary?: string | undefined;
  readonly element: ReactElement;
}

const tool = (
  kind: ToolKind,
  id: string,
  title: string,
  summary: string | undefined,
  element: ReactElement,
): ToolEntry => ({
  key: `${kind}:${id}`,
  kind,
  title,
  label: `${KINDS[kind].prefix} · ${title}`,
  summary,
  element,
});

/** Every tool a toolkit declares, in schema order. */
function listTools(toolkit: CourseStudyToolkit): readonly ToolEntry[] {
  const tree = toolkit.decisionTree;
  return [
    tool('decision', tree.id, tree.title, tree.summary, <DecisionTreeTool tree={tree} hideSummary />),
    ...toolkit.calculators.map((spec) =>
      tool('calculator', spec.id, spec.title, spec.summary, <CalculatorTool spec={spec} hideSummary />),
    ),
    ...toolkit.comparisonMatrices.map((matrix) =>
      tool(
        'comparison',
        matrix.id,
        matrix.title,
        matrix.summary,
        <ComparisonTool matrix={matrix} hideSummary />,
      ),
    ),
    ...toolkit.idiomTranslators.map((translator) =>
      tool(
        'idioms',
        translator.id,
        translator.title,
        translator.summary,
        <IdiomsTool translator={translator} hideSummary />,
      ),
    ),
    ...toolkit.memoryInspectors.map((inspector) =>
      tool(
        'memory',
        inspector.id,
        inspector.title,
        inspector.summary,
        <MemoryTool inspector={inspector} hideSummary />,
      ),
    ),
    ...toolkit.refactorClinics.map((clinic) =>
      tool('clinic', clinic.id, clinic.title, clinic.summary, <ClinicTool clinic={clinic} hideSummary />),
    ),
    ...toolkit.referenceDecks.map((deck) =>
      tool(
        'reference',
        deck.id,
        deck.title,
        deck.summary,
        <ReferenceDeckView deck={deck} nested hideSummary />,
      ),
    ),
    ...(toolkit.realWorldScenarios.length
      ? [
          {
            key: 'scenarios',
            kind: 'scenarios',
            title: 'Real-world systems',
            label: 'Real-world systems',
            summary:
              'Production architectures showing where this course’s concepts pay off at scale.',
            element: <ScenariosTool scenarios={toolkit.realWorldScenarios} />,
          } satisfies ToolEntry,
        ]
      : []),
  ];
}

/** Tools grouped by kind; `listTools` keeps each kind contiguous. */
function groupTools(
  tools: readonly ToolEntry[],
): readonly { readonly kind: ToolKind; readonly tools: readonly ToolEntry[] }[] {
  const groups: { kind: ToolKind; tools: ToolEntry[] }[] = [];
  for (const entry of tools) {
    const last = groups.at(-1);
    if (last?.kind === entry.kind) last.tools.push(entry);
    else groups.push({ kind: entry.kind, tools: [entry] });
  }
  return groups;
}

/** The side list of tools on wide screens; narrow panels use the Tool picker instead. */
function ToolRail({
  tools,
  value,
  onChange,
  onModulePage,
}: {
  readonly tools: readonly ToolEntry[];
  readonly value: string | undefined;
  readonly onChange: (key: string) => void;
  readonly onModulePage: boolean;
}) {
  const groups = useMemo(() => groupTools(tools), [tools]);
  const headingId = useId();
  return (
    <nav
      aria-label="Toolkit tools"
      className={cn(
        'hidden flex-col gap-4 self-start border-e border-edge/70 bg-panel2/18 p-3 @3xl:sticky @3xl:flex',
        onModulePage
          ? '@3xl:top-[6.25rem] @3xl:max-h-[calc(100dvh-7rem)] @3xl:overflow-y-auto @3xl:rounded-es-2xl'
          : '@3xl:top-0',
      )}
    >
      {groups.map((group) => {
        const meta = KINDS[group.kind];
        const GroupIcon = meta.icon;
        return (
          <div key={group.kind} className="flex flex-col gap-1">
            <p
              id={`${headingId}-${group.kind}`}
              className="flex items-center gap-1.5 px-2 pb-0.5 text-[11px] font-medium text-ink3"
            >
              <GroupIcon className="size-3.5 shrink-0 opacity-75" aria-hidden="true" />
              <span>{meta.heading}</span>
            </p>
            <ul aria-labelledby={`${headingId}-${group.kind}`} className="flex flex-col gap-0.5">
              {group.tools.map((entry) => {
                const active = entry.key === value;
                return (
                  <li key={entry.key}>
                    <button tabIndex={0}
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => onChange(entry.key)}
                      className={cn(
                        focusRing,
                        'relative min-h-8 w-full break-words rounded-lg px-2.5 py-1.5 text-start text-[12.5px] leading-snug transition-[background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none pointer-coarse:min-h-11',
                        active
                          ? 'bg-[var(--accent)]/12 font-medium text-ink before:absolute before:inset-y-1.5 before:start-0 before:w-0.5 before:rounded-full before:bg-[var(--accent)]'
                          : 'text-ink2 hover:bg-panel2/80 hover:text-ink',
                      )}
                    >
                      {entry.title}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function ToolkitTools({ toolkit }: { readonly toolkit: CourseStudyToolkit }) {
  const onModulePage = useModuleScreen() !== null;
  const tools = useMemo(() => listTools(toolkit), [toolkit]);
  const [toolKey, setToolKey] = useState(() => {
    if (onModulePage) {
      const fromUrl = readUrlParam('tool');
      if (fromUrl && tools.some((entry) => entry.key === fromUrl)) return fromUrl;
    }
    return tools[0]?.key ?? '';
  });
  const [railOpen, setRailOpen] = usePref(TOOL_RAIL_KEY, true);
  const currentIndex = Math.max(
    0,
    tools.findIndex((entry) => entry.key === toolKey),
  );
  const current = tools[currentIndex] ?? tools[0];
  const prevTool = currentIndex > 0 ? tools[currentIndex - 1] : undefined;
  const nextTool = currentIndex < tools.length - 1 ? tools[currentIndex + 1] : undefined;

  const headingLevel = useHeadingLevel(3);
  const KitHeading = `h${headingLevel}` as const;
  const StageHeading = `h${useHeadingLevel(4)}` as const;

  const sectionRef = useRef<HTMLElement>(null);
  const selectTool = useCallback(
    (key: string) => {
      setToolKey(key);
      if (onModulePage) replaceUrlParams({ tool: key });
      const scroller = sectionRef.current?.closest('.overflow-y-auto');
      if (scroller && scroller.scrollTop > 120) {
        scroller.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [onModulePage],
  );

  const currentMeta = current ? KINDS[current.kind] : undefined;
  const CurrentIcon = currentMeta?.icon;

  return (
    <section
      ref={sectionRef}
      className={cn(
        'min-w-0 overflow-x-clip border border-edge bg-panel text-ink',
        onModulePage ? 'rounded-2xl shadow-xs' : 'rounded-xl',
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-edge/80 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <KitHeading
            className={cn(
              'font-semibold leading-snug tracking-[-0.015em] text-ink',
              onModulePage ? 'text-[17px]' : 'text-[15px]',
            )}
          >
            {toolkit.title}
          </KitHeading>
          <p className="max-w-[96ch] text-xs leading-relaxed text-ink3">{toolkit.subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge className="tabular-nums">{countOf(tools.length, 'tool')}</Badge>
          <Button
            size="icon"
            variant="quiet"
            className="hidden size-8 @3xl:inline-flex"
            aria-label="Tool list"
            aria-pressed={railOpen}
            title={railOpen ? 'Hide the tool list' : 'Show the tool list'}
            onClick={() => setRailOpen(!railOpen)}
          >
            {railOpen ? (
              <PanelLeftCloseIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
            ) : (
              <PanelLeftOpenIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
            )}
          </Button>
        </div>
      </header>

      <div
        className={cn(
          'grid min-w-0',
          railOpen && '@3xl:grid-cols-[minmax(14rem,16.5rem)_minmax(0,1fr)]',
        )}
      >
        {railOpen ? (
          <ToolRail
            tools={tools}
            value={current?.key}
            onChange={selectTool}
            onModulePage={onModulePage}
          />
        ) : null}

        <div className="flex min-w-0 flex-col gap-4 p-4 sm:p-6">
          <div className={cn('max-w-md', railOpen && '@3xl:hidden')}>
            <FieldSelect
              label="Tool"
              value={current?.key ?? ''}
              options={tools.map((entry) => ({ value: entry.key, label: entry.label }))}
              onChange={(event) => selectTool(event.target.value)}
            />
          </div>

          {current ? (
            <section
              key={current.key}
              aria-label={current.label}
              className="flex min-w-0 flex-col gap-5"
            >
              <header className="flex flex-col gap-1.5 border-b border-edge/60 pb-4">
                {currentMeta && CurrentIcon ? (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/28 bg-[var(--accent)]/8 px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                      <CurrentIcon className="size-3 shrink-0" aria-hidden="true" />
                      {currentMeta.prefix}
                    </span>
                    <span className="text-[11px] tabular-nums text-ink3">
                      {currentIndex + 1} of {tools.length}
                    </span>
                  </div>
                ) : null}
                <StageHeading
                  className={cn(
                    'text-balance font-semibold leading-snug tracking-[-0.015em] text-ink',
                    onModulePage ? 'text-[16px]' : 'text-[15px]',
                  )}
                >
                  {current.title}
                </StageHeading>
                {current.summary ? (
                  <p className="max-w-[70ch] text-[13px] leading-relaxed text-ink3">
                    {current.summary}
                  </p>
                ) : null}
              </header>

              <StudyBoundary what={`the “${current.title}” tool`} resetKey={current.key}>
                {current.element}
              </StudyBoundary>

              {prevTool || nextTool ? (
                <footer
                  data-print="hide"
                  className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-edge/60 pt-4"
                >
                  {prevTool ? (
                    <button tabIndex={0}
                      type="button"
                      onClick={() => selectTool(prevTool.key)}
                      className={cn(
                        focusRing,
                        'group inline-flex max-w-full items-center gap-2 rounded-lg border border-edge/70 bg-panel2/30 px-3 py-2 text-start text-xs text-ink2 transition-[background-color,border-color,color,transform] duration-150 hover:border-border-control hover:bg-panel2/75 hover:text-ink active:scale-[0.98]',
                      )}
                    >
                      <ArrowLeftIcon
                        className="size-3.5 shrink-0 text-ink3 transition-transform duration-150 group-hover:-translate-x-0.5 rtl:-scale-x-100"
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block text-[10px] text-ink3">Previous tool</span>
                        <span className="block truncate font-medium text-ink">
                          {prevTool.title}
                        </span>
                      </span>
                    </button>
                  ) : (
                    <span />
                  )}
                  {nextTool ? (
                    <button tabIndex={0}
                      type="button"
                      onClick={() => selectTool(nextTool.key)}
                      className={cn(
                        focusRing,
                        'group ms-auto inline-flex max-w-full items-center gap-2 rounded-lg border border-edge/70 bg-panel2/30 px-3 py-2 text-end text-xs text-ink2 transition-[background-color,border-color,color,transform] duration-150 hover:border-border-control hover:bg-panel2/75 hover:text-ink active:scale-[0.98]',
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block text-[10px] text-ink3">Next tool</span>
                        <span className="block truncate font-medium text-ink">
                          {nextTool.title}
                        </span>
                      </span>
                      <ArrowRightIcon
                        className="size-3.5 shrink-0 text-ink3 transition-transform duration-150 group-hover:translate-x-0.5 rtl:-scale-x-100"
                        aria-hidden="true"
                      />
                    </button>
                  ) : null}
                </footer>
              ) : null}
            </section>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function ToolkitView({ kitId }: { readonly kitId: string }) {
  const { courseStudy } = usePlatformHost();
  const load = useCallback(() => courseStudy.load(kitId, 'toolkit'), [courseStudy, kitId]);
  const [toolkit, retry] = useLoad(load);
  const onModulePage = useModuleScreen() !== null;
  const Heading = `h${useHeadingLevel(3)}` as const;

  return toolkit.status === 'ready' ? (
    <ToolkitTools toolkit={toolkit.data} />
  ) : (
    <section
      className={cn(
        'min-w-0 border border-edge bg-panel p-5 text-ink',
        onModulePage ? 'rounded-2xl' : 'rounded-xl',
      )}
    >
      <Heading className="mb-3 text-sm font-semibold text-ink">Toolkit</Heading>
      <NotReady loaded={toolkit} what="toolkit" onRetry={retry} />
    </section>
  );
}
