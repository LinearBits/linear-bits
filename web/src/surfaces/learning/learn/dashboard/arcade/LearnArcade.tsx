import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRightIcon,
  BookOpenIcon,
  Building2Icon,
  ChevronRightIcon,
  LayersIcon,
  Link2Icon,
  NetworkIcon,
  SlidersHorizontalIcon,
  WorkflowIcon,
  FolderTreeIcon,
  LayoutGridIcon,
  ListChecksIcon,
  NotebookPenIcon,
  type LucideIcon,
} from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Course, Item } from '@/content/types';
import { DOJO_GAMES } from '@/content/dojo/dojoRegistry';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useFeatureFlag, useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { ROUTE_FLAG_GATES } from '@/lib/navigation/routeDefs';
import { pagePath } from '@/lib/navigation/appRoute';
import { cn } from '@/lib/utils/cn';
import { useFeaturePlanAccess } from '@/surfaces/learning/learn/premium/featurePlanAccess';
import {
  PRO_LOCK_HOST,
  PRO_LOCK_SR_SUFFIX,
  ProLockBadge,
} from '@linearbits/design/components/ProLockBadge';
import { WorkspacePageHeader } from '@linearbits/design/ui/WorkspacePageHeader';
import { FEATURED_GAMES, SCRATCH_PUZZLES } from './arcadeContent';
import { ArcadeGameCard } from './ArcadeGameCard';
import { ScratchPuzzleCard } from './ScratchPuzzleCard';
import { BinarySearchLesson } from './BinarySearchLesson';
import './learn-arcade.css';
import './study-dashboard.css';

/**
 * The catalog item behind each curated puzzle. Catalog plugin ids carry a
 * course prefix (`prep-arrays-two-sum`), so the slug alone rarely matches:
 * prefer an exact id, then an exact title, then the shortest id ending in
 * `-<slug>` — shortest, so `two-sum` never lands on `…-two-sum-sorted` and a
 * title match keeps `valid-parentheses` off `longest-valid-parentheses`.
 */
export function resolvePuzzleItems(items: readonly Item[]): Map<string, Item> {
  const problems = items.filter((item) => item.kind === 'problem' && item.pluginId);
  const resolved = new Map<string, Item>();
  for (const puzzle of SCRATCH_PUZZLES) {
    const slug = puzzle.pluginId;
    const title = puzzle.title.toLowerCase();
    const match =
      problems.find((item) => item.pluginId === slug) ??
      problems.find((item) => item.title.trim().toLowerCase() === title) ??
      problems
        .filter((item) => item.pluginId!.endsWith(`-${slug}`))
        .sort((a, b) => a.pluginId!.length - b.pluginId!.length)[0];
    if (match) resolved.set(slug, match);
  }
  return resolved;
}

interface LaunchCard {
  title: string;
  icon: LucideIcon;
  locked?: boolean;
  onOpen: () => void;
}

const topicIcons = new Map<string, LucideIcon>([
  ['arrays', LayersIcon],
  ['trees', FolderTreeIcon],
  ['graphs', NetworkIcon],
  ['dynamic-programming', WorkflowIcon],
  ['linked-lists', Link2Icon],
  ['two-pointers', ArrowLeftRightIcon],
  ['sliding-window', SlidersHorizontalIcon],
]);

function StudyTopics({ courses }: { courses: readonly Course[] }) {
  const nav = useWorkspaceNavigation();
  const order = Array.from(topicIcons.keys());
  // Keep Binary Search anchored in the hero workbench when plenty of other topics exist.
  const withoutHero = courses.filter((course) => course.id !== 'binary-search');
  const pool = withoutHero.length >= 5 ? withoutHero : courses;
  const rank = (course: Course) =>
    topicIcons.has(course.id) ? order.indexOf(course.id) : order.length;
  const topics = [...pool].sort((a, b) => rank(a) - rank(b)).slice(0, 5);
  return (
    <section className="study-topics" aria-labelledby="study-topics-title">
      <div className="learn-arcade__section-head">
        <h2 id="study-topics-title">Study topics</h2>
        <button
          tabIndex={0}
          type="button"
          className="study-link"
          onClick={() => nav.enterCourseMap()}
        >
          All courses
        </button>
      </div>
      {topics.length === 0 && (
        <p className="study-topics__empty" role="status">
          The topic list is unavailable. You can still try the lesson and practice examples.
        </p>
      )}
      <div className="study-topics__list">
        {topics.map((course) => {
          const Icon = topicIcons.get(course.id) ?? BookOpenIcon;
          const items = course.topics.flatMap((section) => section.items);
          const readings = items.filter((item) => item.kind === 'reading').length;
          const problems = items.filter((item) => item.kind === 'problem').length;
          return (
            <button
              tabIndex={0}
              type="button"
              className="study-topic"
              key={course.id}
              onClick={() => nav.enterCourseMap(course.id)}
            >
              <span className="study-topic__art">
                <Icon aria-hidden="true" />
              </span>
              <span className="study-topic__text">
                <strong>{course.title}</strong>
                <span>
                  {[
                    readings > 0 && `${readings} lesson${readings === 1 ? '' : 's'}`,
                    problems > 0 && `${problems} problem${problems === 1 ? '' : 's'}`,
                  ]
                    .filter(Boolean)
                    .join(' · ') || course.summary}
                </span>
              </span>
              <ChevronRightIcon aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function LearnArcade({
  guest,
  headingLevel = 1,
  headingId = 'learning-dashboard-title',
}: {
  guest: boolean;
  headingLevel?: 1 | 2;
  headingId?: string;
}) {
  const [selected, setSelected] = useState(SCRATCH_PUZZLES[0]!);
  const practice = useRef<HTMLDivElement>(null);
  const binarySearch = SCRATCH_PUZZLES.find((puzzle) => puzzle.pluginId === 'binary-search')!;
  const chooseProblem = (puzzle: typeof selected, focus = false) => {
    setSelected(puzzle);
    requestAnimationFrame(() => {
      const detail = practice.current?.querySelector('article');
      if (focus) detail?.focus({ preventScroll: true });
      detail?.scrollIntoView({ block: 'nearest' });
    });
  };
  const nav = useWorkspaceNavigation();
  const catalog = useLiveCatalog();
  const dojoOn = useFeatureFlag('dojo');
  const featureGate = useFeatureGate();
  const plansLocked = useFeaturePlanAccess('plans').locked;

  const problemCount = useMemo(
    () => catalog.items.filter((item) => item.kind === 'problem' && item.pluginId).length,
    [catalog],
  );
  const puzzleItems = useMemo(() => resolvePuzzleItems(catalog.items), [catalog]);

  const launches: LaunchCard[] = [
    {
      title: 'Problem library',
      icon: LayoutGridIcon,
      onOpen: () => nav.enterBrowse(null, null),
    },
    {
      title: 'Lessons',
      icon: BookOpenIcon,
      onOpen: () => nav.enterCourseMap(),
    },
    {
      title: 'Practice plans',
      icon: ListChecksIcon,
      locked: plansLocked,
      onOpen: () => nav.enterPlans(),
    },
  ];
  if (featureGate([...ROUTE_FLAG_GATES['learn-memory'].keys, 'memory_rooms'])) {
    launches.push({
      title: 'Memory House',
      icon: Building2Icon,
      onOpen: () => nav.enterMemoryRooms(),
    });
  }
  if (featureGate(ROUTE_FLAG_GATES.scratch.keys)) {
    launches.push({
      title: 'My Scratch',
      icon: NotebookPenIcon,
      onOpen: () => nav.navigateToAppUrl(pagePath('scratch')),
    });
  }

  return (
    <div className="learn-arcade">
      <WorkspacePageHeader
        variant={headingLevel === 2 ? 'section' : 'inline'}
        headingLevel={headingLevel}
        id={headingId}
        title={guest ? 'Learn algorithms' : 'My learning'}
        titleAccessory={
          <ul className="learn-arcade__telemetry" aria-label="Studio at a glance">
            <li>
              <b>{catalog.courses.length || '—'}</b> topics
            </li>
            <li>
              <b>{problemCount > 0 ? problemCount.toLocaleString() : '—'}</b> problems
            </li>
            {dojoOn && (
              <li>
                <b>{DOJO_GAMES.length}</b> games
              </li>
            )}
          </ul>
        }
        actionsClassName="max-sm:ms-0 max-sm:w-full max-sm:justify-start"
        actions={
          <nav aria-label="Studio" className="flex max-w-full flex-wrap gap-x-1 gap-y-0.5">
            {launches.map(({ title, icon: Icon, locked, onOpen }) => (
              <button
                tabIndex={0}
                key={title}
                className="arcade-launch"
                type="button"
                onClick={onOpen}
                aria-label={locked ? title + PRO_LOCK_SR_SUFFIX : title}
              >
                <span
                  className={cn('arcade-launch__icon', locked && PRO_LOCK_HOST)}
                  aria-hidden="true"
                >
                  <Icon />
                  {locked && <ProLockBadge />}
                </span>
                {title}
              </button>
            ))}
          </nav>
        }
      />

      <div className="study-intro">
        <BinarySearchLesson onPractice={() => chooseProblem(binarySearch, true)} />
        <StudyTopics courses={catalog.courses} />
      </div>

      <section className="learn-arcade__section" aria-labelledby="learn-practice-title">
        <div className="learn-arcade__section-head">
          <h2 id="learn-practice-title">Guided practice</h2>
          <button
            tabIndex={0}
            className="study-link"
            type="button"
            onClick={() => nav.enterBrowse(null, null)}
          >
            All problems
          </button>
        </div>
        <div className="study-practice" ref={practice}>
          <ol className="study-problems" aria-label="Practice problems">
            {SCRATCH_PUZZLES.map((puzzle, i) => (
              <li key={puzzle.pluginId}>
                <button
                  tabIndex={0}
                  type="button"
                  aria-pressed={selected === puzzle}
                  onClick={() => chooseProblem(puzzle)}
                >
                  <span className="study-problem-index" aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="study-problem-name">{puzzle.title}</span>
                  <span className="study-difficulty" data-difficulty={puzzle.difficulty}>
                    {puzzle.difficulty}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <ScratchPuzzleCard
            key={selected.pluginId}
            puzzle={selected}
            item={puzzleItems.get(selected.pluginId)}
            onOpenProblem={(id) => nav.openProblem(id)}
          />
        </div>
      </section>

      {dojoOn && (
        <section className="learn-arcade__section" aria-labelledby="learn-arcade-games">
          <div className="learn-arcade__section-head">
            <h2 id="learn-arcade-games">Algorithm games</h2>
            <button
              tabIndex={0}
              type="button"
              className="study-link"
              onClick={() => nav.enterDojo()}
            >
              All games
            </button>
          </div>
          <div className="learn-arcade__games">
            {FEATURED_GAMES.map((game) => (
              <ArcadeGameCard key={game.gameId} game={game} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
