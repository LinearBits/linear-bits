/**
 * Similar problems node: a compact list of the problems that share this one's
 * code shape, technique, pattern or family — the problem page's Similar
 * dialog, as rows. A row puts that problem on the board as a card linked from
 * this one (or shows it when it is already here); the arrow opens that
 * problem's own study canvas; the footer (and the header ↗) opens the full
 * dialog. The kinship index loads once the card is first seen up close; a
 * candidate whose host hides solutions gets the rows without the app links.
 */
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ArrowUpRightIcon,
  ListPlusIcon,
  LockIcon,
  PlusIcon,
  ShapesIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  ensureSimilarProblemsIndex,
  useSimilarProblems,
  type SimilarProblem,
} from '@/content/similarProblems';
import { getLiveCatalog, useCatalogItem } from '@/content/catalogStore';
import type { Item } from '@/content/types';
import { countLabel } from '@/lib/utils/plural';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { RELATION_ICON } from '@/surfaces/learning/learn/similar/similarParts';
import { useSimilarDialogNeighbours } from '@/surfaces/learning/learn/similar/useSimilarDialogNeighbours';
import { problemStudyCanvasPath } from '@/lib/navigation/problemCanvasUrl';
import type { IdeaNote, IdeaNotePreset } from './ideaBoardDocument';
import { problemStudioUrl } from './ideaBoardLinks';
import { candidatePolicy } from './ideaBoardViewer';
import { problemsOnBoard } from './ideaProblemNode';
import type {
  IdeaNodeAction,
  IdeaNodeBodyProps,
  IdeaNodeEnv,
  IdeaNodeKindModule,
} from './ideaNodeTypes';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import './idea-node-study.css';

const ROWS = 4;

interface SimilarRow {
  itemId: string;
  title: string;
  difficulty?: string | undefined;
  label: string;
  icon: LucideIcon;
}

const toRow = (problem: SimilarProblem): SimilarRow => ({
  itemId: problem.itemId,
  title: problem.title,
  difficulty: problem.difficulty,
  label: problem.relationLabel,
  icon: RELATION_ICON[problem.relation] ?? ShapesIcon,
});

/**
 * The same neighbours, in the same order, as the problem page's Similar
 * dialog; a problem with none of those kinships falls back to its neighbours
 * in the path, so the card is never empty. Null while the index loads.
 */
function useSimilarRows(item: Item): SimilarRow[] | null {
  const runtime = useAppRuntime();
  const indexQuery = useQuery(
    {
      queryKey: ['similar-problems-index'],
      staleTime: Infinity,
      queryFn: async () => {
        try {
          await ensureSimilarProblemsIndex(runtime);
        } catch {
          // Index may fall back to path neighbours.
        }
        return true;
      },
    },
    runtime.queryClient,
  );
  const indexReady = indexQuery.isSuccess;
  const neighbours = useSimilarDialogNeighbours(item);
  const nearby = useSimilarProblems(item, ROWS);
  return useMemo(() => {
    if (!indexReady) return null;
    return (neighbours.length ? neighbours : nearby).map(toRow);
  }, [indexReady, neighbours, nearby]);
}

/** The full Similar dialog on the problem page. */
function similarDialogHref(itemId: string): string {
  const url = new URL(problemStudioUrl(itemId), 'http://local');
  url.searchParams.set('similar', itemId);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** A row's problem card and the label of the link to it. */
function similarCard(row: SimilarRow): { preset: IdeaNotePreset; label: string } {
  return {
    preset: {
      kind: 'problem',
      title: row.title.slice(0, 100),
      referenceId: row.itemId,
      color: 'sky',
    },
    label: row.label.toLowerCase(),
  };
}

/** Show the problem's card when it is on the board, else add it beside this one. */
function placeSimilar(row: SimilarRow, note: IdeaNote, board: IdeaBoardApi, env: IdeaNodeEnv) {
  const existing = board.notes.find(
    (other) => other.kind === 'problem' && other.referenceId === row.itemId,
  );
  if (existing) {
    env.select(existing.id);
    env.reveal(existing.id);
    return;
  }
  if (!board.canEdit) return;
  const { preset, label } = similarCard(row);
  env.addLinked(note.id, preset, { side: 'bottom', label });
}

/** The rows each card lists right now, so its "Add all" adds exactly those. */
const LISTED_ROWS_TOKEN = createRuntimeToken<Map<string, readonly SimilarRow[]>>(
  'career/similar-listed-rows',
);
/**
 * Cards whose "Add all" just ran: `env.board()` is the last render's board, so
 * a second run before the next render would add the same problems again.
 */
const ADDING_ALL_TOKEN = createRuntimeToken<Set<string>>('career/similar-adding-all');
const listedRowsOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(LISTED_ROWS_TOKEN, () => new Map());
const addingAllOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(ADDING_ALL_TOKEN, () => new Set());

/** Every listed problem not on the board yet, fanned out below this card. */
function addAllSimilar(note: IdeaNote, env: IdeaNodeEnv): void {
  const rows = listedRowsOf(env.runtime)?.get(note.id);
  if (!rows) {
    env.notify('Similar problems are still loading');
    return;
  }
  const addingAll = addingAllOf(env.runtime);
  if (addingAll?.has(note.id)) return;
  const here = problemsOnBoard(env.board().notes);
  const missing = rows.filter((row: SimilarRow) => !here.has(row.itemId));
  if (!missing.length) {
    env.notify('Every similar problem is already on the board');
    return;
  }
  addingAll?.add(note.id);
  setTimeout(() => addingAll?.delete(note.id), 500);
  const added = env.addLinkedMany(note.id, missing.map(similarCard), 'bottom').length;
  env.notify(
    added ? `Added ${countLabel(added, 'similar problem')}` : 'Could not add similar problems',
  );
}

function SimilarList({ item, note, board, env, far }: IdeaNodeBodyProps & { item: Item }) {
  const runtime = useAppRuntime();
  const loaded = useSimilarRows(item);
  useEffect(() => {
    if (!loaded) return;
    const listedRows = listedRowsOf(runtime)!;
    listedRows.set(note.id, loaded.slice(0, ROWS));
    return () => {
      listedRows.delete(note.id);
    };
  }, [note.id, loaded, runtime]);
  // Rows ask "is it here?" against one set, rebuilt only when the board's cards change.
  const notes = board.notes;
  const here = useMemo(() => problemsOnBoard(notes), [notes]);
  const appLinks = !candidatePolicy(env).hideSolutions;
  const studyCanvasOn = useFeatureFlag('study_canvas');
  const similarDialogOn = useFeatureFlag('similar_problems');
  // Say a neighbour is walled before the click puts a locked card on the board.
  const verdictFor = useCatalogItemVerdict();
  const all = loaded ?? [];
  const rows = all.slice(0, ROWS);
  if (far) {
    return (
      <p className="idea-study__status">
        <ShapesIcon size={12} aria-hidden /> {loaded ? `${all.length} similar` : 'Similar'}
      </p>
    );
  }
  if (!rows.length) {
    return (
      <p className="idea-study__status" role="status">
        {loaded ? 'No similar problems yet.' : 'Finding similar problems…'}
      </p>
    );
  }
  return (
    <div className="idea-similar-wrap">
      <ul className="idea-similar" aria-label="Similar problems">
        {rows.map((row) => {
          const Icon = row.icon;
          const onBoard = here.has(row.itemId);
          const locked = verdictFor(row.itemId).locked;
          return (
            <li key={row.itemId} className="idea-similar__row" data-on={onBoard || undefined}>
              {/* A div, not a button: a press that travels drags the card, a click picks the row. */}
              <div
                role="button"
                tabIndex={!onBoard && !board.canEdit ? -1 : 0}
                className="idea-similar__pick"
                aria-disabled={!onBoard && !board.canEdit ? true : undefined}
                aria-label={`${onBoard ? 'Show' : 'Add'} ${row.title} (${row.label}${locked ? ', locked' : ''})`}
                title={onBoard ? 'Show its card' : 'Add its card to the board'}
                onClick={(event) => {
                  event.stopPropagation();
                  placeSimilar(row, note, board, env);
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  event.preventDefault();
                  event.stopPropagation();
                  placeSimilar(row, note, board, env);
                }}
              >
                <span className="idea-similar__icon" aria-hidden>
                  <Icon size={12} />
                </span>
                <span className="idea-similar__text">
                  <span className="idea-similar__title">{row.title}</span>
                  <span className="idea-similar__why">{row.label}</span>
                </span>
                {locked ? <LockIcon size={11} aria-hidden className="idea-similar__add" /> : null}
                {row.difficulty ? (
                  <span className="idea-similar__level" data-level={row.difficulty.toLowerCase()}>
                    {row.difficulty}
                  </span>
                ) : null}
                {onBoard ? null : <PlusIcon size={12} aria-hidden className="idea-similar__add" />}
              </div>
              {appLinks && studyCanvasOn ? (
                <a
                  className="idea-similar__open"
                  href={problemStudyCanvasPath(row.itemId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open the ${row.title} study canvas`}
                  title="Open its study canvas"
                  onClick={(event) => event.stopPropagation()}
                >
                  <ArrowUpRightIcon size={12} aria-hidden />
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>
      {appLinks && similarDialogOn && all.length > rows.length ? (
        <a
          className="idea-similar__more"
          href={similarDialogHref(item.id)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => event.stopPropagation()}
        >
          {all.length - rows.length} more like this
          <ArrowUpRightIcon size={11} aria-hidden />
        </a>
      ) : null}
    </div>
  );
}

function SimilarBody(props: IdeaNodeBodyProps) {
  const { note, far, onStage = true } = props;
  const item = useCatalogItem(note.referenceId);
  // The kinship index is a chunk of its own: load it once the card is seen up
  // close, then keep the rows (zooming out shows their count).
  const visible = !far && onStage;
  const [seen, setSeen] = useState(visible);
  if (visible && !seen) setSeen(true);
  if (!note.referenceId || !item) {
    return (
      <p className="idea-study__status">
        {note.referenceId ? 'Not in this catalog.' : 'This card is not tied to a problem.'}
      </p>
    );
  }
  if (!seen) {
    return (
      <p className="idea-study__status">
        <ShapesIcon size={12} aria-hidden /> Similar
      </p>
    );
  }
  return <SimilarList {...props} item={item} />;
}

function similarActions({ note, board, env }: IdeaNodeBodyProps): IdeaNodeAction[] {
  const problem = note.referenceId
    ? board.notes.find(
        (other) => other.kind === 'problem' && other.referenceId === note.referenceId,
      )
    : undefined;
  // Unknown until the rows load; the action says so when run.
  const listed = listedRowsOf(env.runtime)?.get(note.id);
  const here = problemsOnBoard(board.notes);
  return [
    {
      id: 'add-all',
      label: 'Add all similar problems',
      icon: ListPlusIcon,
      group: 'create',
      disabled:
        !board.canEdit || (!!listed && listed.every((row: SimilarRow) => here.has(row.itemId))),
      run: () => addAllSimilar(note, env),
    },
    {
      id: 'problem',
      label: 'Show the problem card',
      icon: ShapesIcon,
      group: 'create',
      disabled: !problem,
      run: () => {
        if (!problem) return;
        env.select(problem.id);
        env.reveal(problem.id);
      },
    },
  ];
}

export const SIMILAR_NODE: IdeaNodeKindModule = {
  kind: 'similar',
  label: 'Similar problems',
  icon: ShapesIcon,
  size: { width: 360, height: 220 },
  minSize: { width: 240, height: 120 },
  Body: SimilarBody,
  actions: similarActions,
  edit: 'none',
  href: (note, env) =>
    note.referenceId && env?.similarProblemsEnabled?.() !== false
      ? similarDialogHref(note.referenceId)
      : null,
  summary: (note) => {
    const item = note.referenceId ? getLiveCatalog().getItem(note.referenceId) : undefined;
    return item ? `Problems like ${item.title}` : 'Similar problems';
  },
  skin: () => 'notebook',
};
