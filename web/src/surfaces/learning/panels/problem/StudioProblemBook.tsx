import { memo, useMemo, useState, type ReactNode } from 'react';
import { Accordion, AccordionItem } from '@linearbits/design/ui/Accordion';
import type { ProblemPlugin } from '@/core';
import type { Item } from '@/content/types';
import type { CanvasActions, InputFrameCounts } from '@/lib/canvas';
import {
  CanvasActionsProvider,
  CanvasStaticProvider,
  DEFAULT_LAYOUT_VISUALIZE_OPTIONS,
} from '@/surfaces/collaboration/canvas';
import { ProblemOverviewBody } from '@/surfaces/learning/panels/problem/ProblemOverviewBody';
import { AiCoachPopover } from '@/surfaces/learning/learn/ai/AiCoachPopover';
import { useAiCoachAvailable } from '@/surfaces/learning/learn/ai/useAiCoachAvailable';
import { echoesForText, loadEchoIndex } from '@/content/echoes';
import type { EchoGroup } from '@/lib/echoes/types';
import {
  CodeStudioProvider,
  SharedCodeStudioProvider,
} from '@/surfaces/learning/learn/studio/CodeStudio';
import {
  ProblemRecallDojoProvider,
  SharedProblemRecallDojoProvider,
} from '@/surfaces/learning/learn/problems/ProblemRecallDojo';

const noopSetSelectedNode = () => {};

/**
 * The problem stage keeps this book mounted under the Run canvas. Wrapped
 * around both, these are the one CodeStudio and Recall Dojo state the two
 * share: the book's and the canvas's own `keepPage` providers then read it
 * instead of each holding a variant pick, draft machine and dojo gates.
 * Lives in the book's chunk so the hub loads it with the book.
 */
export function StudioProblemProviders({ item, children }: { item: Item; children: ReactNode }) {
  return (
    <SharedCodeStudioProvider item={item}>
      <SharedProblemRecallDojoProvider item={item}>{children}</SharedProblemRecallDojoProvider>
    </SharedCodeStudioProvider>
  );
}
const noopFocusPanel = () => {};
const noopAdvancePractice = () => {};
const noopSpawnConnectedPanel = () => {};

/**
 * The Understand spread (brief | illustrate). It stays the visible page while
 * the learner is on Understand. The React Flow canvas mounts only when they
 * leave for Run or another stage, so opening a problem does not paint this
 * spread a second time inside the canvas.
 */
export const StudioProblemBook = memo(function StudioProblemBook({
  item,
  plugin,
  inputId = '',
  setInputId,
  customInput = null,
  setCustomInput,
}: {
  item: Item;
  /** Real animation plugin, once it has loaded. Until then the book uses a placeholder. */
  plugin?: ProblemPlugin<unknown, unknown> | null | undefined;
  inputId?: string;
  setInputId?: (id: string) => void;
  customInput?: unknown;
  setCustomInput?: (value: unknown) => void;
}) {
  const coachAvailable = useAiCoachAvailable();
  const [selectedPatternLessonId, setSelectedPatternLessonId] = useState<string | null>(null);
  // The hub reuses this stage across problems, so the pick belongs to the
  // problem it was made on (as in StudioProblemCanvas and ProblemPage). Reset
  // during render so the next problem never paints with the old pick.
  const [pickItemId, setPickItemId] = useState(item.id);
  if (pickItemId !== item.id) {
    setPickItemId(item.id);
    setSelectedPatternLessonId(null);
  }
  const placeholder = useMemo(() => pendingPlugin(item.id), [item.id]);
  const resolvedPlugin = plugin ?? placeholder;
  const inputFrameCounts = useMemo<InputFrameCounts>(() => new Map(), []);
  const actions = useMemo<CanvasActions>(
    () => ({
      focusPanel: noopFocusPanel,
      advancePractice: noopAdvancePractice,
      layoutVisualizeOptions: DEFAULT_LAYOUT_VISUALIZE_OPTIONS,
      spawnConnectedPanel: noopSpawnConnectedPanel,
      openPatternLesson: (patternId) => {
        setSelectedPatternLessonId(patternId);
      },
    }),
    [],
  );
  const staticValue = useMemo(
    () => ({
      plugin: resolvedPlugin,
      item,
      inputId,
      setInputId: setInputId ?? ignoreInputId,
      customInput,
      setCustomInput: setCustomInput ?? ignoreCustomInput,
      selectedPatternLessonId,
      inputFrameCounts,
      selectedNode: null,
      setSelectedNode: noopSetSelectedNode,
    }),
    [
      resolvedPlugin,
      item,
      inputId,
      setInputId,
      customInput,
      setCustomInput,
      selectedPatternLessonId,
      inputFrameCounts,
    ],
  );

  return (
    <CanvasStaticProvider value={staticValue}>
      <CanvasActionsProvider value={actions}>
        <CodeStudioProvider keepPage>
          <ProblemRecallDojoProvider>
            <div
              className="problem-studio-book learning-studio-canvas__flow flex h-full min-h-0 flex-col"
              data-testid="problem-studio-book"
            >
              <div
                className="panel-node panel-node--studio flex h-full min-h-0 min-w-0 flex-1 flex-col"
                data-panel-kind="overview"
              >
                <ProblemOverviewBody
                  coach={
                    coachAvailable && item.kind === 'problem' && item.id ? (
                      <ProblemBookCoachEntry key={item.id} item={item} />
                    ) : undefined
                  }
                />
              </div>
            </div>
          </ProblemRecallDojoProvider>
        </CodeStudioProvider>
      </CanvasActionsProvider>
    </CanvasStaticProvider>
  );
});

function ProblemBookCoachEntry({ item }: { item: Item }) {
  return (
    <div className="mx-2">
      <AiCoachPopover item={item} context="problem" align="left">
        <ProblemBookEchoesProbe />
      </AiCoachPopover>
    </div>
  );
}

function ProblemBookEchoesProbe() {
  // Items carry no starter code, so the old prefill was always `// <title>`: a
  // comment the index cannot match. The learner pastes the shape to look for.
  const [snippet, setSnippet] = useState('');
  const [groups, setGroups] = useState<EchoGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [outcome, setOutcome] = useState<'idle' | 'done' | 'failed'>('idle');

  const runEchoSearch = async () => {
    const clean = snippet.trim();
    if (!clean) return;
    setLoading(true);
    try {
      setGroups(echoesForText(await loadEchoIndex(), clean).slice(0, 6));
      setOutcome('done');
    } catch {
      setGroups([]);
      setOutcome('failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Accordion>
      <AccordionItem title="Explore Code Echoes across catalog">
        <div className="space-y-2">
          <p className="text-ink3">Search the catalog for problems that share a code pattern.</p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="Code pattern to search for echoes"
              value={snippet}
              onChange={(e) => setSnippet(e.target.value)}
              placeholder="e.g. left, right = 0, len(nums) - 1"
              className="flex-1 rounded border border-edge bg-panel px-2 py-1 font-mono text-xs text-ink"
            />
            <button
              tabIndex={0}
              type="button"
              disabled={loading || !snippet.trim()}
              onClick={() => void runEchoSearch()}
              className="rounded bg-accent/15 px-2.5 py-1 font-semibold text-accent hover:bg-accent/25"
            >
              {loading ? 'Scanning…' : 'Find echoes'}
            </button>
          </div>
          {outcome === 'failed' && !loading ? (
            <p role="alert" className="text-bad">
              Code Echoes could not load. Try again.
            </p>
          ) : outcome === 'done' && !loading ? (
            groups.length === 0 ? (
              <p className="text-ink3">No structural echoes matched this snippet yet.</p>
            ) : (
              <ul className="space-y-1.5 pt-1">
                {groups.map((g) => (
                  <li key={g.key} className="rounded border border-edge/60 bg-panel/70 p-2">
                    <div className="font-semibold text-ink">
                      {g.label} · {g.members.length} matching problems
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {g.members.slice(0, 5).map((m) => (
                        <span
                          key={m.problemId}
                          className="rounded bg-bg px-1.5 py-0.5 font-mono text-2xs text-ink2 border border-edge/50"
                        >
                          {m.problemId}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </div>
      </AccordionItem>
    </Accordion>
  );
}

function ignoreInputId(_id: string) {}
function ignoreCustomInput(_value: unknown) {}

function pendingPlugin(id: string): ProblemPlugin<unknown, unknown> {
  return {
    meta: {
      id,
      title: id,
      difficulty: 'Easy',
      tags: [],
      summary: '',
    },
    inputs: [],
    record: () => [],
    View: () => null,
  } as ProblemPlugin<unknown, unknown>;
}
