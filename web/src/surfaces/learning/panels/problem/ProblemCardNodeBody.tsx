import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckIcon,
  ChevronDownIcon,
  Code2Icon,
  CopyIcon,
  ExternalLinkIcon,
  FileTextIcon,
  ListChecksIcon,
  PlayIcon,
} from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogLive';
import { useProblemBrief } from '@/surfaces/learning/sync/useProblemBrief';
import { difficultyTone } from '@/surfaces/collaboration/canvas';
import { Chip } from '@linearbits/design/ui/Chip';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useBoard } from '@/surfaces/collaboration/board';
import { cn } from '@/lib/utils/cn';
import { getCanonicalInterviewStub } from '@/store/persistence/canonicalInterviewStubs';
import { copyText } from '@/platform/clipboard';
import type { PanelNodeBodyProps } from '@/core/panelNodeBodyTypes';
import { PanelNodeHeader } from '../PanelNodeHeader';
import { useNodeDataChoice } from '../shared/useNodeDataChoice';
import { useCanModifyCanvas } from '@/lib/canvas/canvasActions';
import { ProblemBoundChip } from './ProblemBoundPopover';

type ProblemTab = 'statement' | 'code' | 'cases';

const EMPTY_INPUTS = [] as const;

function fallbackStarterCode(title: string, lang: 'typescript' | 'python' | 'javascript'): string {
  if (lang === 'python') {
    return `# Open "${title}" in Studio to load its problem starter signature.\ndef solve(*args):\n    pass`;
  }
  return `// Open "${title}" in Studio to load its problem starter signature.\nfunction solve(...args${lang === 'typescript' ? ': unknown[]' : ''}) {\n}`;
}

export interface ProblemCardNodeBodyProps extends Partial<
  Pick<PanelNodeBodyProps, 'id' | 'data' | 'headerProps'>
> {
  problemId?: string;
}

export function ProblemCardNodeBody({
  id = 'problem-card',
  data = { kind: 'problem-card', title: 'Problem', collapsed: false },
  headerProps,
  problemId,
}: ProblemCardNodeBodyProps) {
  const liveCatalog = useLiveCatalog();
  const { enterProblemInMode } = useWorkspaceNavigation();
  const board = useBoard();
  const setNodes = board?.setNodes;
  // A read-only seat sees the pick but cannot change it for the room.
  const canModifyCanvas = useCanModifyCanvas();

  const problemItems = useMemo(
    () => liveCatalog.items.filter((item) => item.kind === 'problem'),
    [liveCatalog.items],
  );

  const [selectedProblemId, setSelectedProblemId] = useNodeDataChoice(
    problemId ?? (data?.problemId as string | undefined),
    problemItems[0]?.id ?? 'two-sum',
  );
  const [activeTab, setActiveTab] = useState<ProblemTab>('statement');
  const [copied, setCopied] = useState(false);
  const [selectedLang, setSelectedLang] = useState<'typescript' | 'python' | 'javascript'>(
    'typescript',
  );

  const currentItem = useMemo(
    () => problemItems.find((p) => p.id === selectedProblemId) ?? problemItems[0],
    [problemItems, selectedProblemId],
  );

  const fallbackItem = useMemo(
    () =>
      ({
        id: selectedProblemId || 'two-sum',
        title: 'Two Sum',
        kind: 'problem' as const,
        difficulty: 'easy' as const,
        tags: ['array'],
        summary:
          'Given an array of integers, return indices of the two numbers such that they add up to target.',
      }) as unknown as import('@/content/types').Item,
    [selectedProblemId],
  );

  const activeItem = currentItem ?? fallbackItem;

  const { brief } = useProblemBrief(activeItem, EMPTY_INPUTS);

  const starterCodeByLang = useMemo(() => {
    const stub = getCanonicalInterviewStub(activeItem.pluginId ?? activeItem.id);
    if (stub) {
      return {
        typescript: stub.typescriptContent,
        python: stub.pythonContent,
        javascript: stub.typescriptContent,
      };
    }
    return {
      typescript: fallbackStarterCode(activeItem.title, 'typescript'),
      python: fallbackStarterCode(activeItem.title, 'python'),
      javascript: fallbackStarterCode(activeItem.title, 'javascript'),
    };
  }, [activeItem.id, activeItem.pluginId, activeItem.title]);

  const onSelectProblem = useCallback(
    (newId: string) => {
      setSelectedProblemId(newId);
      setNodes((current) =>
        current.map((node) => {
          if (node.id === id) {
            const hit = problemItems.find((p) => p.id === newId);
            return {
              ...node,
              data: {
                ...node.data,
                problemId: newId,
                title: hit?.title ?? node.data.title,
              },
            };
          }
          return node;
        }),
      );
    },
    [id, problemItems, setNodes, setSelectedProblemId],
  );

  const copiedTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (copiedTimer.current != null) window.clearTimeout(copiedTimer.current);
    },
    [],
  );

  const onCopyCode = useCallback(() => {
    const code = starterCodeByLang[selectedLang] ?? '';
    void copyText(code).then((ok) => {
      if (!ok) {
        setCopied(false);
        return;
      }
      setCopied(true);
      if (copiedTimer.current != null) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 2000);
    });
  }, [selectedLang, starterCodeByLang]);

  const onRunInStudio = useCallback(() => {
    if (currentItem) enterProblemInMode(currentItem.id, 'learn');
  }, [currentItem, enterProblemInMode]);

  const diffTone = currentItem?.difficulty ? difficultyTone(currentItem.difficulty) : 'default';
  const statementText =
    brief?.statements?.join('\n\n') || currentItem?.summary || 'Review and solve this challenge.';

  return (
    <div className="problem-card-node flex h-full min-h-0 w-full flex-col overflow-hidden bg-panel text-ink">
      {headerProps ? (
        <PanelNodeHeader
          {...headerProps}
          inlineToolbar={
            <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
              <div className="relative flex items-center">
                <select
                  value={selectedProblemId}
                  onChange={(e) => onSelectProblem(e.target.value)}
                  disabled={!canModifyCanvas}
                  className="nodrag h-6 appearance-none rounded border border-edge bg-panel2 px-2 pr-6 text-xs font-medium text-ink outline-none transition hover:border-accent focus:border-accent"
                  aria-label="Select Problem"
                >
                  {problemItems.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon className="pointer-events-none absolute right-1.5 h-3 w-3 text-ink3" />
              </div>
              {currentItem?.difficulty && <Chip tone={diffTone}>{currentItem.difficulty}</Chip>}
            </div>
          }
        />
      ) : (
        <div className="flex items-center justify-between border-b border-edge bg-panel2/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-ink">Problem</span>
            <div className="relative flex items-center">
              <select
                value={selectedProblemId}
                onChange={(e) => onSelectProblem(e.target.value)}
                disabled={!canModifyCanvas}
                className="nodrag h-6 appearance-none rounded border border-edge bg-panel2 px-2 pr-6 text-xs font-medium text-ink outline-none transition hover:border-accent focus:border-accent"
                aria-label="Select Problem"
              >
                {problemItems.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute right-1.5 h-3 w-3 text-ink3" />
            </div>
          </div>
          {currentItem?.difficulty && <Chip tone={diffTone}>{currentItem.difficulty}</Chip>}
        </div>
      )}

      {/* Meta Bar */}
      <div className="nodrag flex flex-wrap items-center justify-between gap-2 border-b border-edge/60 bg-panel2/40 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {currentItem?.tags?.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-edge/40 px-2 py-0.5 font-mono text-2xs text-ink2"
            >
              #{tag}
            </span>
          ))}
        </div>
        {currentItem && (
          <button
            tabIndex={0}
            type="button"
            onClick={() => enterProblemInMode(currentItem.id, 'learn')}
            className="flex items-center gap-1 text-xs font-medium text-accent transition hover:underline"
            title="Open in Full Study Studio"
          >
            <span>Open Solver</span>
            <ExternalLinkIcon size={12} />
          </button>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="nodrag flex border-b border-edge bg-panel2/20 px-3">
        <button
          tabIndex={0}
          type="button"
          onClick={() => setActiveTab('statement')}
          className={cn(
            'flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition',
            activeTab === 'statement'
              ? 'border-accent text-accent'
              : 'border-transparent text-ink3 hover:text-ink',
          )}
        >
          <FileTextIcon size={13} />
          <span>Statement</span>
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => setActiveTab('code')}
          className={cn(
            'flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition',
            activeTab === 'code'
              ? 'border-accent text-accent'
              : 'border-transparent text-ink3 hover:text-ink',
          )}
        >
          <Code2Icon size={13} />
          <span>Starter Code</span>
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => setActiveTab('cases')}
          className={cn(
            'flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition',
            activeTab === 'cases'
              ? 'border-accent text-accent'
              : 'border-transparent text-ink3 hover:text-ink',
          )}
        >
          <ListChecksIcon size={13} />
          <span>Test Cases</span>
        </button>
      </div>

      {/* Main Body */}
      <div className="nodrag flex-1 overflow-y-auto p-3.5 text-xs leading-relaxed text-ink2">
        {activeTab === 'statement' ? (
          <div className="space-y-3.5">
            <div>
              <h3 className="font-semibold text-ink text-sm mb-1">{currentItem?.title}</h3>
              <p className="text-ink2 leading-relaxed whitespace-pre-line">{statementText}</p>
            </div>

            {brief?.cases && brief.cases.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-xs font-bold uppercase tracking-wider text-ink3 flex items-center gap-1.5">
                  <svg className="h-3 w-3 text-accent" viewBox="0 0 16 16" fill="none">
                    <path
                      d="M3 4H13M3 8H13M3 12H9"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                  <span>Examples</span>
                </div>
                {brief.cases.slice(0, 2).map((c, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-edge/80 bg-panel2/60 p-2.5 font-mono text-xs space-y-1.5 shadow-sm"
                  >
                    <div className="flex items-start gap-2">
                      <span className="text-ink3 select-none">In:</span>
                      <span className="text-ink font-semibold flex-1 overflow-x-auto">
                        {String(c.input)}
                      </span>
                    </div>
                    {c.output !== undefined && (
                      <div className="flex items-start gap-2">
                        <span className="text-ink3 select-none">Out:</span>
                        <span className="text-good font-semibold flex-1 overflow-x-auto">
                          {String(c.output)}
                        </span>
                      </div>
                    )}
                    {c.note && (
                      <p className="font-sans text-xs text-ink3 pt-1 border-t border-edge/40">
                        {c.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {brief?.constraints && brief.constraints.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-xs font-bold uppercase tracking-wider text-ink3">
                  Constraints
                </div>
                <ul className="list-disc list-inside space-y-1 font-mono text-xs text-ink2">
                  {brief.constraints.map((cnst, i) => (
                    <ProblemBoundChip key={i} constraint={cnst} allConstraints={brief.constraints}>
                      {cnst}
                    </ProblemBoundChip>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : activeTab === 'code' ? (
          <div className="flex h-full flex-col space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex gap-1">
                {(['typescript', 'python', 'javascript'] as const).map((lang) => (
                  <button
                    tabIndex={0}
                    key={lang}
                    type="button"
                    onClick={() => setSelectedLang(lang)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-mono capitalize transition',
                      selectedLang === lang
                        ? 'bg-accent text-[var(--accent-contrast)] font-semibold shadow-sm'
                        : 'bg-panel2 text-ink3 hover:text-ink',
                    )}
                  >
                    {lang}
                  </button>
                ))}
              </div>
              <button
                tabIndex={0}
                type="button"
                onClick={onCopyCode}
                className="flex items-center gap-1.5 rounded-md border border-edge bg-panel2 px-2.5 py-1 text-xs font-medium text-ink2 transition hover:text-ink hover:border-accent"
              >
                {copied ? <CheckIcon size={12} className="text-good" /> : <CopyIcon size={12} />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            {/* Terminal View with Gutter */}
            <div className="flex-1 overflow-hidden rounded-xl border border-edge bg-[#0c1017] shadow-inner flex">
              <div className="select-none py-3 px-2 text-right font-mono text-xs text-slate-600 bg-black/30 border-r border-white/5 space-y-0 leading-relaxed min-w-[2.2rem]">
                {(starterCodeByLang[selectedLang] ?? '').split('\n').map((_, idx) => (
                  <div key={idx}>{idx + 1}</div>
                ))}
              </div>
              <pre className="flex-1 overflow-x-auto p-3 font-mono text-xs text-slate-200 leading-relaxed">
                <code>{starterCodeByLang[selectedLang]}</code>
              </pre>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-ink3 flex items-center gap-1.5">
                <svg className="h-3 w-3 text-accent" viewBox="0 0 16 16" fill="none">
                  <path
                    d="M2 4L8 10L14 4"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                </svg>
                <span>Runner Verification</span>
              </span>
              <button
                tabIndex={!currentItem ? -1 : 0}
                type="button"
                onClick={onRunInStudio}
                disabled={!currentItem}
                className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 px-3 py-1.5 text-xs font-bold text-white shadow-md shadow-indigo-500/20 transition hover:brightness-110 active:scale-95 disabled:opacity-50"
                title="Run your solution against these cases in the studio"
              >
                <PlayIcon size={12} fill="currentColor" />
                <span>Open in Studio</span>
              </button>
            </div>

            {!brief?.cases?.length ? (
              <p className="text-xs text-ink3">
                No sample cases for this problem yet. The studio has the full case set.
              </p>
            ) : null}
            <div className="space-y-2">
              {(brief?.cases ?? []).map((c, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-lg border border-edge bg-panel2/50 p-2.5 font-mono text-xs shadow-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 select-none">#{idx + 1}</span>
                    <span className="text-ink font-medium">{String(c.input)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
