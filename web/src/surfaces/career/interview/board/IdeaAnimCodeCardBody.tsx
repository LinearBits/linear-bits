/**
 * Animation code node: the source a problem's replay walks, with the line of
 * the replay's current step lit, as in the replay dialog's code pane. It
 * follows the replay card linked into it (else the problem's replay card on
 * the board), so stepping the replay steps the code. The language is shared
 * with the room (`meta.lang`). Reading the source follows the problem's
 * practice access, like the dialog, and a candidate whose host hides
 * solutions never sees it.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Code2Icon, EyeOffIcon, FilmIcon, Link2Icon, LogInIcon, SparklesIcon } from 'lucide-react';
import { problemContentIdForItem } from '@/content/catalog';
import { getLiveCatalog, useCatalogItem } from '@/content/catalogStore';
import type { Item } from '@/content/types';
import {
  DEFAULT_PROGRAMMING_LANGUAGE,
  normalizeProgrammingLanguage,
  PROGRAMMING_LANGUAGE_LABELS,
  PROGRAMMING_LANGUAGES,
  type ProgrammingLanguage,
} from '@/lib/programmingLanguage';
import { problemSourceLookupId } from '@/lib/run/problemSourceAvailability';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  mergeCatalogItemAccess,
  PracticeAccessContext,
  usePracticeAccess,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import {
  AnimationCodePanel,
  pickReplayVariant,
} from '@/surfaces/learning/panels/problem/AnimationCodePanel';
import { listProblemAnimations } from '@/content/problemAnimations';
import { useProblemCodeVariants } from '@/surfaces/learning/learn/problems/codeVariants';
import { ProSolutionLanguageGate } from '@/surfaces/learning/learn/premium/ProSolutionLanguageGate';
import { SolutionViewConsent } from '@/surfaces/learning/panels/problem/run-studio/ReferencePeek';
import {
  recordedSolutionVariants,
  useSolutionViewGate,
} from '@/surfaces/learning/panels/problem/run-studio/useSolutionViewGate';
import { lockedLine, useAppEntityAccess } from './appEntities/appEntityAccess';
import { animationPreset, resolveAnimationId } from './ideaAnimationNode';
import type { IdeaLink, IdeaNote } from './ideaBoardDocument';
import { candidatePolicy } from './ideaBoardViewer';
import { useSharedNoteMeta } from './ideaCardBodyKit';
import { IdeaTypeAlongNode } from './IdeaTypeAlongNode';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { useReplayFrame } from './ideaReplayFrames';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import '@/surfaces/learning/panels/problem/ProblemAnimationDialog.css';
import './idea-node-study.css';

const isLanguage = (value: unknown): value is ProgrammingLanguage =>
  typeof value === 'string' && (PROGRAMMING_LANGUAGES as readonly string[]).includes(value);

/** The replay card this code follows: one linked into it, else the problem's replay on the board. */
export function followedReplay(
  notes: readonly IdeaNote[],
  links: readonly Pick<IdeaLink, 'source' | 'target'>[],
  card: Pick<IdeaNote, 'id' | 'referenceId'>,
): IdeaNote | null {
  const byId = new Map(notes.map((note) => [note.id, note]));
  for (const link of links) {
    const other =
      link.target === card.id
        ? byId.get(link.source)
        : link.source === card.id
          ? byId.get(link.target)
          : undefined;
    if (other?.kind === 'animation') return other;
  }
  if (!card.referenceId) return null;
  return (
    notes.find((note) => note.kind === 'animation' && note.referenceId === card.referenceId) ?? null
  );
}

interface CodeStageProps {
  item: Item;
  animationId: string;
  referenceReplay: boolean;
  approachId: string | undefined;
  methodLabel: string;
  note: IdeaNote;
  board: IdeaBoardApi;
  followId: string | null;
}

/**
 * The source is a paid part of the problem. The board has no practice provider,
 * so the item's own verdict decides (as on the problem card), and nothing that
 * loads the source mounts until that verdict is open: `useProblemCodeVariants`
 * reads practice access from context, which on a board is open by default.
 */
function CodeStage(props: CodeStageProps) {
  const access = mergeCatalogItemAccess(usePracticeAccess(), useCatalogItemAccess(props.item.id));
  if (access.state === 'resolving') {
    return (
      <p className="idea-study__status" role="status">
        Checking access…
      </p>
    );
  }
  if (access.state !== 'open') {
    const Icon = access.reason === 'sign-in' ? LogInIcon : SparklesIcon;
    return (
      <p className="idea-study__status idea-study__locked" data-lock={access.reason}>
        <Icon size={12} aria-hidden />
        <span>{lockedLine(access.reason, 'source')}</span>
      </p>
    );
  }
  return (
    <PracticeAccessContext.Provider value={access}>
      <CodeSource {...props} />
    </PracticeAccessContext.Provider>
  );
}

function CodeSource({
  item,
  animationId,
  referenceReplay,
  approachId,
  methodLabel,
  note,
  board,
  followId,
}: CodeStageProps) {
  const problemSource = referenceReplay || Boolean(approachId);
  const runnerProblemId = problemSource ? problemSourceLookupId(item) : animationId;
  const solutionView = useSolutionViewGate(null);
  const gateCode = false;
  const {
    variants: fallbackVariants,
    proSolutionLanguages: fallbackProLanguages,
    resolved: fallbackResolved,
    runnerSupportSettled = true,
  } = useProblemCodeVariants(
    problemSource ? problemContentIdForItem(item) : animationId,
    {},
    runnerProblemId,
    problemSource ? item.id : animationId,
    !gateCode,
  );
  const variants = useMemo(() => {
    if (!gateCode) return fallbackVariants;
    return recordedSolutionVariants(solutionView.data, runnerProblemId, runnerSupportSettled);
  }, [fallbackVariants, gateCode, runnerProblemId, runnerSupportSettled, solutionView.data]);
  const proSolutionLanguages = gateCode
    ? (solutionView.data?.proSolutionLanguages ?? [])
    : fallbackProLanguages;
  const resolved = gateCode ? solutionView.data != null : fallbackResolved;
  const languages = useMemo(
    () =>
      PROGRAMMING_LANGUAGES.filter(
        (language) =>
          normalizeProgrammingLanguage(pickReplayVariant(variants, language, approachId)?.lang) ===
          language,
      ),
    [variants, approachId],
  );
  const [wanted, setLanguage] = useSharedNoteMeta(
    note,
    board,
    'lang',
    DEFAULT_PROGRAMMING_LANGUAGE,
    isLanguage,
  );
  const language = languages.includes(wanted)
    ? wanted
    : languages.includes(DEFAULT_PROGRAMMING_LANGUAGE)
      ? DEFAULT_PROGRAMMING_LANGUAGE
      : (languages[0] ?? DEFAULT_PROGRAMMING_LANGUAGE);
  const variant = pickReplayVariant(variants, language, approachId);
  const live = useReplayFrame(followId);
  const move = live && live.animationId === animationId ? live.move : undefined;
  const [view, setView] = useState<'typealong' | 'replay'>('typealong');
  // Running the replay opens Follow replay; picking Type-along mid-run holds until the replay restarts.
  const seenIndex = useRef<number | null>(null);
  const heldTypeAlong = useRef(false);
  const liveIndex = live && live.animationId === animationId ? live.index : null;
  useEffect(() => {
    const previous = seenIndex.current;
    seenIndex.current = liveIndex;
    if (liveIndex === null || previous === null || previous === liveIndex) return;
    if (liveIndex === 0) heldTypeAlong.current = false;
    if (!heldTypeAlong.current) setView('replay');
  }, [liveIndex]);
  const [lineNumbers, setLineNumbers] = useSharedNoteMeta(
    note,
    board,
    'numbers',
    true,
    (value): value is boolean => typeof value === 'boolean',
  );

  if (gateCode && solutionView.needsConsent) {
    return <SolutionViewConsent gate={solutionView} title="Reference solution" />;
  }
  if (!variant) {
    return (
      <p className="idea-study__status" role="status">
        {resolved ? 'This replay ships no source yet.' : 'Loading the source…'}
      </p>
    );
  }
  return (
    <div className="idea-animcode" data-testid={`idea-anim-code-${note.id}`}>
      <div className="idea-animcode__bar">
        {languages.length > 1 ? (
          <div className="idea-animcode__langs" role="group" aria-label="Source language">
            {languages.map((entry) => (
              <button
                tabIndex={0}
                key={entry}
                type="button"
                aria-pressed={entry === language}
                onClick={(event) => {
                  event.stopPropagation();
                  setLanguage(entry);
                }}
              >
                {PROGRAMMING_LANGUAGE_LABELS[entry]}
              </button>
            ))}
          </div>
        ) : (
          <span className="idea-animcode__lang">{PROGRAMMING_LANGUAGE_LABELS[language]}</span>
        )}
        {proSolutionLanguages?.length ? (
          <ProSolutionLanguageGate
            languages={proSolutionLanguages.filter((entry) => {
              const language = normalizeProgrammingLanguage(entry);
              return language !== null && !languages.includes(language);
            })}
          />
        ) : null}
        <div className="idea-animcode__modes" role="group" aria-label="Code view">
          <button
            tabIndex={0}
            type="button"
            aria-pressed={view === 'typealong'}
            onClick={(event) => {
              event.stopPropagation();
              heldTypeAlong.current = live !== null && live.index > 0;
              setView('typealong');
            }}
          >
            Type-along
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-pressed={view === 'replay'}
            onClick={(event) => {
              event.stopPropagation();
              setView('replay');
            }}
          >
            Follow replay
          </button>
        </div>
        {view === 'replay' ? (
          <span className="idea-animcode__follow" data-live={live ? '' : undefined}>
            <FilmIcon size={11} aria-hidden />
            {live ? `step ${live.index} / ${Math.max(0, live.total - 1)}` : 'Play the replay'}
          </span>
        ) : null}
      </div>
      <div
        className="idea-animcode__panel nodrag nowheel"
        onKeyDown={(event) => event.stopPropagation()}
      >
        {view === 'typealong' ? (
          <IdeaTypeAlongNode
            code={variant.text}
            lang={language}
            itemId={`replay-${animationId}`}
            curriculumItemId={item.id}
            lineNumbers={lineNumbers}
            onLineNumbersChange={setLineNumbers}
            codeShape
            className="idea-animcode__typealong"
            dock={<span className="idea-animcode__dock">{methodLabel} method</span>}
          />
        ) : (
          <AnimationCodePanel
            animationId={animationId}
            variant={variant}
            move={move}
            {...(referenceReplay ? {} : { methodLabel: `${methodLabel} method` })}
          />
        )}
      </div>
    </div>
  );
}

function AnimCodeBody(props: IdeaNodeBodyProps) {
  const { note, board, env, far, onStage = true } = props;
  const item = useCatalogItem(note.referenceId);
  const access = useAppEntityAccess(item ? { type: 'catalog', itemId: item.id } : null);
  const animations = useMemo(() => (item ? listProblemAnimations(item) : []), [item]);
  // Board-reading kind: this runs on every document edit, so scan only when notes or links change.
  const { notes, links } = board;
  const followed = useMemo(
    () => followedReplay(notes, links, { id: note.id, referenceId: note.referenceId }),
    [notes, links, note.id, note.referenceId],
  );
  const animationId = followed
    ? resolveAnimationId(followed, animations)
    : (animations[0]?.id ?? null);
  const chosen = animations.find((entry) => entry.id === animationId);

  if (!note.referenceId || !item) {
    return (
      <p className="idea-study__status">
        {note.referenceId ? 'Not in this catalog.' : 'This card is not tied to a problem.'}
      </p>
    );
  }
  if (!animationId) return <p className="idea-study__status">This problem has no replay yet.</p>;
  if (!access.read) {
    const Icon = access.reason === 'sign-in' ? LogInIcon : SparklesIcon;
    return (
      <p className="idea-study__status idea-study__locked" data-lock={access.reason}>
        <Icon size={12} aria-hidden />
        <span>{lockedLine(access.reason ?? 'plan', 'replay', access.pending)}</span>
      </p>
    );
  }
  if (candidatePolicy(env).hideSolutions) {
    return (
      <p className="idea-study__status idea-study__locked" data-lock="host">
        <EyeOffIcon size={12} aria-hidden />
        <span>The host hid solutions for this session.</span>
      </p>
    );
  }
  if (far || !onStage) {
    return (
      <p className="idea-study__status">
        <Code2Icon size={12} aria-hidden /> {chosen?.variant ?? 'Reference'} code
      </p>
    );
  }
  return (
    <CodeStage
      key={animationId}
      item={item}
      animationId={animationId}
      referenceReplay={animationId === animations[0]?.id}
      approachId={chosen?.approachId}
      methodLabel={chosen?.variant?.trim() || chosen?.title || 'Replay'}
      note={note}
      board={board}
      followId={followed?.id ?? null}
    />
  );
}

function animCodeActions({ note, board, env }: IdeaNodeBodyProps): IdeaNodeAction[] {
  const ref = note.referenceId;
  const item = ref ? getLiveCatalog().getItem(ref) : undefined;
  const followed = followedReplay(board.notes, board.links, note);
  const hasReplay = !!item && listProblemAnimations(item).length > 0;
  return [
    {
      id: 'replay',
      label: followed ? 'Show the replay it follows' : 'Add the replay',
      icon: FilmIcon,
      group: 'create',
      primary: true,
      disabled: !ref || (!followed && (!board.canEdit || !hasReplay)),
      run: () => {
        if (followed) {
          env.select(followed.id);
          env.reveal(followed.id);
          return;
        }
        if (!hasReplay) return;
        const preset = ref ? animationPreset(ref, item) : null;
        if (preset)
          env.addLinked(note.id, preset, { side: 'top', label: 'same step', direction: 'into' });
      },
    },
    {
      id: 'link-replay',
      label: 'Follow the problem’s replay',
      icon: Link2Icon,
      group: 'edit',
      disabled: !board.canEdit || !followed,
      run: () => {
        if (!followed) return;
        const linked = board.links.some(
          (link) =>
            (link.source === followed.id && link.target === note.id) ||
            (link.source === note.id && link.target === followed.id),
        );
        if (linked) {
          env.notify('Already following this replay');
          return;
        }
        board.checkpoint();
        board.addLink(followed.id, note.id, { relation: 'supports' }, 'same step');
      },
    },
  ];
}

export const ANIM_CODE_NODE: IdeaNodeKindModule = {
  kind: 'anim-code',
  label: 'Animation code',
  icon: Code2Icon,
  size: { width: 460, height: 380 },
  minSize: { width: 280, height: 200 },
  Body: AnimCodeBody,
  actions: animCodeActions,
  edit: 'none',
  summary: (note) => {
    const item = note.referenceId ? getLiveCatalog().getItem(note.referenceId) : undefined;
    return item ? `${item.title} · animation code` : 'Animation code';
  },
  skin: () => 'typealong',
};
