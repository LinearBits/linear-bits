/**
 * Doodle node: a problem's doodle explainer (the hand-drawn, step-by-step
 * walkthrough the problem page opens from Doodles) on a sheet of notebook
 * paper. The step and, for a problem with several solutions, the method are
 * shared with the room (`meta.step`, `meta.method`): editors turn the page or
 * switch the method, everyone else follows. Each viewer loads a method with
 * their own access, so a method they may not see shows its lock instead. The
 * explainer and its stylesheet load the first time the card is seen up close.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PencilLineIcon,
  SquareArrowOutUpRightIcon,
  LogInIcon,
  SparklesIcon,
} from 'lucide-react';
import { getLiveCatalog, useCatalogItem } from '@/content/catalogStore';
import { useAuthOptional } from '@/platform/session/authContext';
import type { ScribbleExplainer } from '@/lib/memory/scribbleHost';
import { lockedLine, useAppEntityAccess } from './appEntities/appEntityAccess';
import { problemStudioUrl } from './ideaBoardLinks';
import { candidatePolicy } from './ideaBoardViewer';
import type { IdeaNote } from './ideaBoardDocument';
import { useSharedNoteMeta } from './ideaCardBodyKit';
import { loadDoodleModules, type DoodleModules } from './ideaDoodleRegistry';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import './idea-node-study.css';

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isString = (value: unknown): value is string => typeof value === 'string';

function doodleHref(note: Pick<IdeaNote, 'referenceId'>): string | null {
  if (!note.referenceId) return null;
  const url = new URL(problemStudioUrl(note.referenceId), 'http://local');
  url.searchParams.set('scribble', note.referenceId);
  return `${url.pathname}${url.search}${url.hash}`;
}

type Loaded =
  | {
      status: 'ready';
      itemId: string;
      explainer: ScribbleExplainer;
      registry: DoodleModules['registry'];
      layout: DoodleModules['layout'];
    }
  | { status: 'none' | 'error' | 'locked'; itemId: string };

const isLocked = (error: unknown) => error instanceof Error && error.name === 'ScribbleLockedError';

function useDoodles(
  itemId: string,
  enabled: boolean,
): { loaded: Loaded | null; retry: () => void } {
  const runtime = useAppRuntime();
  const query = useQuery<Loaded>(
    {
      queryKey: ['idea-doodle', itemId],
      enabled: Boolean(enabled && itemId),
      staleTime: Infinity,
      // A failed or locked answer must not outlive the card: reopening asks again.
      gcTime: 0,
      retry: false,
      queryFn: async (): Promise<Loaded> => {
        try {
          const { registry, layout } = await loadDoodleModules(runtime);
          if (!registry.hasScribbleExplainer(itemId)) return { status: 'none', itemId };
          const explainer = await registry.loadScribbleExplainer(itemId, undefined, runtime);
          return { status: 'ready', itemId, explainer, registry, layout };
        } catch (error) {
          // The API serves doodles only with the solution; a readable lock is still locked.
          return { status: isLocked(error) ? 'locked' : 'error', itemId };
        }
      },
    },
    runtime.queryClient,
  );
  const retrying = query.isFetching && query.data?.status === 'error';
  return {
    loaded: enabled && !retrying && query.data && query.data.itemId === itemId ? query.data : null,
    retry: () => {
      void query.refetch();
    },
  };
}

type MethodLoad =
  | { status: 'none' | 'loading' | 'locked' | 'error' }
  | { status: 'ready'; explainer: ScribbleExplainer };

/** One alternate method's explainer, loaded with this viewer's own access. */
function useMethodDoodles(
  registry: DoodleModules['registry'],
  itemId: string,
  method: string,
): { load: MethodLoad; retry: () => void } {
  const runtime = useAppRuntime();
  const query = useQuery<MethodLoad>(
    {
      queryKey: ['idea-doodle-method', itemId, method],
      enabled: Boolean(method),
      staleTime: Infinity,
      // A failed or locked answer must not outlive the card: reopening asks again.
      gcTime: 0,
      retry: false,
      queryFn: async (): Promise<MethodLoad> => {
        try {
          const explainer = await registry.loadScribbleExplainer(itemId, method, runtime);
          return { status: 'ready', explainer };
        } catch (error) {
          return { status: isLocked(error) ? 'locked' : 'error' };
        }
      },
    },
    runtime.queryClient,
  );
  const load: MethodLoad = !method
    ? { status: 'none' }
    : query.isFetching || !query.data
      ? { status: 'loading' }
      : query.data;
  return {
    load,
    retry: () => {
      void query.refetch();
    },
  };
}

/** Steps in each doodle card's explainer, once loaded (the toolbar's Next stops at the last). */
const DOODLE_STEPS_TOKEN = createRuntimeToken<Map<string, number>>('career/doodle-steps');
const doodleStepsOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(DOODLE_STEPS_TOKEN, () => new Map());

function DoodleSheet({
  note,
  explainer,
  layout,
  wanted,
  setStep,
  picker,
}: {
  note: IdeaNote;
  explainer: ScribbleExplainer;
  layout: DoodleModules['layout'];
  wanted: number;
  setStep: (step: number) => void;
  picker: ReactNode;
}) {
  const runtime = useAppRuntime();
  const total = explainer.steps.length;
  const index = Math.max(0, Math.min(total - 1, Math.round(wanted)));
  useEffect(() => {
    const steps = doodleStepsOf(runtime)!;
    steps.set(note.id, total);
    return () => {
      steps.delete(note.id);
    };
  }, [note.id, runtime, total]);
  const stepValue = useMemo(() => ({ index, total }), [index, total]);
  const step = explainer.steps[index];
  if (!step) return <p className="idea-study__status">These doodles have no steps yet.</p>;
  const View = step.View;
  const go = (next: number) => setStep(Math.max(0, Math.min(total - 1, next)));
  return (
    <div className="idea-doodle overview-book-shell">
      <div className="sx-dialog overview-book-spread idea-doodle__sheet" data-tone={step.tone}>
        {picker}
        <div className="idea-doodle__body">
          <layout.ScribbleStepContext.Provider value={stepValue}>
            <div key={step.id} className="sx-sheet" data-step={step.id}>
              <View />
            </div>
          </layout.ScribbleStepContext.Provider>
        </div>
        <nav className="idea-doodle__nav" aria-label="Doodle steps">
          <button
            tabIndex={0}
            type="button"
            aria-label="Previous step"
            disabled={index === 0}
            onClick={(event) => {
              event.stopPropagation();
              go(index - 1);
            }}
          >
            <ChevronLeftIcon size={13} aria-hidden />
          </button>
          <ol className="idea-doodle__dots">
            {explainer.steps.map((entry, i) => (
              <li key={entry.id}>
                <button
                  tabIndex={0}
                  type="button"
                  data-tone={entry.tone}
                  aria-current={i === index ? 'step' : undefined}
                  aria-label={`Step ${i + 1}: ${entry.label}`}
                  title={entry.label}
                  onClick={(event) => {
                    event.stopPropagation();
                    go(i);
                  }}
                />
              </li>
            ))}
          </ol>
          <span className="idea-doodle__where" aria-live="polite">
            {index + 1}/{total} · {step.label}
          </span>
          <button
            tabIndex={0}
            type="button"
            aria-label="Next step"
            disabled={index >= total - 1}
            onClick={(event) => {
              event.stopPropagation();
              go(index + 1);
            }}
          >
            <ChevronRightIcon size={13} aria-hidden />
          </button>
        </nav>
      </div>
    </div>
  );
}

/**
 * A loaded card: the method picker (when the problem has other solutions) over
 * the sheet of the method the room is on. Picking a method starts it at step 1.
 */
function DoodleMethods({
  note,
  board,
  reference,
  registry,
  layout,
}: {
  note: IdeaNote;
  board: IdeaNodeBodyProps['board'];
  reference: ScribbleExplainer;
  registry: DoodleModules['registry'];
  layout: DoodleModules['layout'];
}) {
  const auth = useAuthOptional();
  const [wanted, setStep] = useSharedNoteMeta(note, board, 'step', 0, isNumber);
  const [chosen, setMethod] = useSharedNoteMeta(note, board, 'method', '', isString);
  const methods = reference.methods ?? [];
  // A method the reference no longer lists falls back to the main way.
  const method = methods.some((entry) => entry.approachId && entry.approachId === chosen)
    ? chosen
    : '';
  const { load, retry } = useMethodDoodles(registry, reference.itemId, method);
  const picker =
    methods.length > 1 ? (
      <div className="idea-doodle__methods nodrag" onClick={(event) => event.stopPropagation()}>
        <layout.MethodPicker
          methods={methods}
          current={method || undefined}
          pending={load.status === 'loading' ? method : null}
          onPick={(next) => {
            setMethod(next ?? '');
            setStep(0);
          }}
        />
      </div>
    ) : null;

  if (load.status === 'none' || load.status === 'ready') {
    return (
      <DoodleSheet
        note={note}
        explainer={load.status === 'ready' ? load.explainer : reference}
        layout={layout}
        wanted={wanted}
        setStep={setStep}
        picker={picker}
      />
    );
  }
  const signedIn = !!auth?.profile && !auth.isAnonymous;
  return (
    <div className="idea-doodle overview-book-shell">
      <div className="sx-dialog overview-book-spread idea-doodle__sheet">
        {picker}
        {load.status === 'loading' ? (
          <p className="idea-study__status" role="status">
            Unrolling the doodles…
          </p>
        ) : load.status === 'locked' ? (
          <p
            className="idea-study__status idea-study__locked"
            data-lock={signedIn ? 'plan' : 'sign-in'}
          >
            {signedIn ? (
              <SparklesIcon size={12} aria-hidden />
            ) : (
              <LogInIcon size={12} aria-hidden />
            )}
            <span>{lockedLine(signedIn ? 'plan' : 'sign-in', 'way to solve it')}</span>
          </p>
        ) : (
          <p className="idea-study__status" role="alert">
            These doodles could not load.
            <button
              tabIndex={0}
              type="button"
              className="idea-study__retry"
              onClick={(event) => {
                event.stopPropagation();
                retry();
              }}
            >
              Try again
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

function DoodleBody({ note, board, far, onStage = true }: IdeaNodeBodyProps) {
  const item = useCatalogItem(note.referenceId);
  const access = useAppEntityAccess(item ? { type: 'catalog', itemId: item.id } : null);
  // Load once the card is first seen up close, then keep it.
  const visible = !far && onStage;
  const [seen, setSeen] = useState(visible);
  if (visible && !seen) setSeen(true);
  const { loaded, retry } = useDoodles(item?.id ?? '', seen && access.read);

  if (!note.referenceId || !item) {
    return (
      <p className="idea-study__status">
        {note.referenceId ? 'Not in this catalog.' : 'This card is not tied to a problem.'}
      </p>
    );
  }
  if (!access.read || loaded?.status === 'locked') {
    const Icon = access.reason === 'sign-in' ? LogInIcon : SparklesIcon;
    return (
      <p className="idea-study__status idea-study__locked" data-lock={access.reason}>
        <Icon size={12} aria-hidden />
        <span>{lockedLine(access.reason ?? 'plan', 'problem', access.pending)}</span>
      </p>
    );
  }
  if (far) {
    return (
      <p className="idea-study__status">
        <PencilLineIcon size={12} aria-hidden /> Doodles
      </p>
    );
  }
  if (!loaded) {
    return (
      <p className="idea-study__status" role="status">
        Unrolling the doodles…
      </p>
    );
  }
  if (loaded.status !== 'ready') {
    if (loaded.status === 'none')
      return <p className="idea-study__status">This problem has no doodles yet.</p>;
    return (
      <p className="idea-study__status" role="alert">
        The doodles could not load.
        <button
          tabIndex={0}
          type="button"
          className="idea-study__retry"
          onClick={(event) => {
            event.stopPropagation();
            retry();
          }}
        >
          Try again
        </button>
      </p>
    );
  }
  return (
    <DoodleMethods
      note={note}
      board={board}
      reference={loaded.explainer}
      registry={loaded.registry}
      layout={loaded.layout}
    />
  );
}

function doodleActions({ note, board, env }: IdeaNodeBodyProps): IdeaNodeAction[] {
  const total = doodleStepsOf(env.runtime)?.get(note.id) ?? null;
  const last = total === null ? Infinity : total - 1;
  const step = isNumber(note.meta.step)
    ? Math.max(0, Math.min(last, Math.round(note.meta.step)))
    : 0;
  // The full doodles open on the problem page, where the solution is one click away.
  const href = candidatePolicy(env).hideSolutions ? null : doodleHref(note);
  // Until the sheet has loaded here the step count is unknown: the page can go back, not on.
  const turn = (next: number) =>
    board.setNoteMeta(
      note.id,
      { step: Math.max(0, Math.min(total === null ? step : last, next)) },
      { untracked: true },
    );
  const actions: IdeaNodeAction[] = [
    {
      id: 'prev',
      label: 'Previous step',
      icon: ChevronLeftIcon,
      group: 'edit',
      primary: true,
      disabled: !board.canEdit || step === 0,
      run: () => turn(step - 1),
    },
    {
      id: 'next',
      label: 'Next step',
      icon: ChevronRightIcon,
      group: 'edit',
      primary: true,
      disabled: !board.canEdit || total === null || step >= last,
      run: () => turn(step + 1),
    },
  ];
  if (href)
    actions.push({
      id: 'open-doodles',
      label: 'Open the full doodles',
      icon: SquareArrowOutUpRightIcon,
      group: 'app',
      run: () => window.open(href, '_blank', 'noopener,noreferrer'),
    });
  return actions;
}

export const DOODLE_NODE: IdeaNodeKindModule = {
  kind: 'doodle',
  label: 'Doodles',
  icon: PencilLineIcon,
  size: { width: 440, height: 440 },
  minSize: { width: 300, height: 260 },
  Body: DoodleBody,
  actions: doodleActions,
  edit: 'none',
  href: doodleHref,
  skin: () => 'notebook',
  summary: (note) => {
    const item = note.referenceId ? getLiveCatalog().getItem(note.referenceId) : undefined;
    return item ? `${item.title} doodles` : 'Doodles';
  },
};
