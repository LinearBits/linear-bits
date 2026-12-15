import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { Lock, SearchX } from 'lucide-react';
import { publicAppUrl } from '@linearbits/shared/api/config';
import {
  PUBLIC_PROBLEM_PREVIEWS,
  type PublicProblemPreview,
} from '@/content/publicProblemPreviews';
import { isProProblemId } from '@/content/proProblemIds';
import { isProOnlyProblem } from '@/content/catalogLock';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Catalog } from '@/content/catalog';
import {
  publicProblemRoomImageSrcSet,
  publicProblemRoomImageUrl,
} from '@/content/publicProblemPreviewAssets';
import {
  PUBLIC_PROBLEM_GALLERY_AVIF_MEDIA,
  PUBLIC_PROBLEM_GALLERY_IMAGE_SIZES,
  publicProblemGalleryAvif,
} from '@/content/publicProblemGalleryLayout';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { itemIdForPublicProblemSlug, publicProblemSlug } from '@/content/publicProblemSlugs';
import { usePageSeo, type UsePageSeoOptions } from '@/hooks/useDocumentTitle';
import type { ReadTierPublicBrief } from '@/content/readTierPublicBriefContract';
import { FREE_PROBLEMS_PROMISE } from '@/lib/seo/site';
import { countLabel } from '@/lib/utils/plural';
import { buildFreeTierCopy } from '@/surfaces/commerce/billing/catalog/freeTierCopy';
import { useSiteStats } from '@/shell/config/siteStats';
import {
  buildAppUrl,
  decodeRoutePart,
  pathnameRest,
  pushAppUrl,
  readCurrentPage,
  replaceAppUrl,
  subscribeAppUrl,
} from '@/lib/navigation/appRoute';
import {
  bindMemoryRoomsUrlHost,
  isPlainMemoryRoomTarget,
  memoryRoomsHashBody,
  type MemoryRoomsUrlHost,
} from '@/lib/navigation/memoryRoomsRoute';
import { prefetchCatalogProvider, prefetchMemoryRoomsPage } from '@/shell/prefetchRoomChunks';
import { seoRoute } from '@/lib/seo';
import { pullPublicProblemPreviews } from '@/platform/api/contentApi';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { NotFoundPanel } from '@/shell/NotFoundPanel';
import { RouteFallback } from '@/shell/RouteFallback';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { SharePageButton } from '@/surfaces/learning/learn/share/SharePageButton';
import { ProblemScratchButton } from '@/shell/ProblemScratchButton';
import { validatedPublicProblemPreviews } from './publicProblemPreviewCollection';
import {
  MEMORY_GALLERY_LABEL,
  PUBLIC_PROBLEMS_HUB_EYEBROW,
  PUBLIC_PROBLEMS_HUB_H1,
  PUBLIC_PROBLEMS_HUB_LANGUAGE_CTA,
  PUBLIC_PROBLEMS_HUB_TOUR,
  buildPublicProblemsSeo,
  buildPublicStatementSeo,
  publicMemoryRoomPath,
  publicProblemPath,
  type PublicStatement,
} from './publicProblemsSeo';
import './publicProblemsPage.css';

const PROBLEMS_ROOT = 'learn/problems';
const PUBLIC_PROBLEM_HUB_VIEW_KEY = 'linear-pad.public-problems.view.v1';
const MemoryRoomsSurface = lazy(() =>
  prefetchMemoryRoomsPage().then((module) => ({ default: module.MemoryRoomsSurface })),
);
// The route opts out of the app's catalog boundary (statement pages paint
// without the full catalog); the room brings the same provider itself.
const RoomCatalogProvider = lazy(() =>
  prefetchCatalogProvider().then((module) => ({ default: module.CatalogProvider })),
);
const CompanyInterviewTags = lazy(() =>
  import('@/surfaces/learning/learn/problems/company-tags').then((module) => ({
    default: module.CompanyInterviewTags,
  })),
);

function PublicCompanyTags(props: ComponentProps<typeof CompanyInterviewTags>) {
  return (
    <Suspense fallback={<span className="public-problem-company-placeholder" aria-hidden="true" />}>
      <CompanyInterviewTags {...props} />
    </Suspense>
  );
}

/** The `/learn/problems/{segment}` segment as written: null on the hub, undefined off it. */
function readPublicProblemSegment(pathname?: string): string | null | undefined {
  const current = pathname ?? (typeof location === 'undefined' ? '' : location.pathname);
  const rest = pathnameRest(current);
  if (rest === PROBLEMS_ROOT) return null;
  if (!rest.startsWith(`${PROBLEMS_ROOT}/`)) return undefined;
  const parts = rest.slice(PROBLEMS_ROOT.length + 1).split('/');
  if (parts.length !== 1 || !parts[0]) return undefined;
  return decodeRoutePart(parts[0]) || undefined;
}

/** The item id the URL names; a public slug resolves to its id. */
export function readPublicProblemItemId(pathname?: string): string | null | undefined {
  const segment = readPublicProblemSegment(pathname);
  return typeof segment === 'string' ? itemIdForPublicProblemSlug(segment) : segment;
}

function usePublicProblemSegment(): string | null | undefined {
  const [segment, setSegment] = useState(() => readPublicProblemSegment());
  useEffect(() => {
    // A room walk that hands off to the Memory House leaves this route; the
    // route change unmounts the page, so its last id must not flash a 404.
    const sync = () => {
      if (readCurrentPage() === 'problems') setSegment(readPublicProblemSegment());
    };
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, []);
  return segment;
}

function Difficulty({ value }: { value: PublicProblemPreview['difficulty'] }) {
  return <span className={`public-problem-difficulty is-${value.toLowerCase()}`}>{value}</span>;
}

function usePublicProblemPreviews(): readonly PublicProblemPreview[] {
  const catalog = useLiveCatalog();
  const [previews, setPreviews] =
    useState<readonly PublicProblemPreview[]>(PUBLIC_PROBLEM_PREVIEWS);
  useEffect(() => {
    const controller = new AbortController();
    void pullPublicProblemPreviews(controller.signal).then((result) => {
      if (!result.ok || !result.data || controller.signal.aborted) return;
      const validated = validatedPublicProblemPreviews(result.data, PUBLIC_PROBLEM_PREVIEWS);
      if (validated) setPreviews(validated);
    });
    return () => controller.abort();
  }, []);
  return useMemo(
    () =>
      previews.map((preview) => {
        if (preview.locked || !isProPreview(preview, catalog)) return preview;
        return {
          ...preview,
          locked: true,
          room: null,
          recall: { ...preview.recall, feedback: `The pattern is ${preview.recall.answer}.` },
        };
      }),
    [catalog, previews],
  );
}

type HubDifficulty = 'All' | PublicProblemPreview['difficulty'];
type HubView = 'gallery' | 'list';

const HUB_DIFFICULTIES: readonly HubDifficulty[] = ['All', 'Easy', 'Medium', 'Hard'];

let inMemoryHubView: HubView = 'gallery';

function readHubView(): HubView {
  try {
    const val = localStorage.getItem(PUBLIC_PROBLEM_HUB_VIEW_KEY);
    if (val === 'list' || val === 'gallery') {
      inMemoryHubView = val;
      return val;
    }
    return inMemoryHubView;
  } catch {
    return inMemoryHubView;
  }
}

function normalized(text: string): string {
  return text.normalize('NFC').trim().toLowerCase();
}

/**
 * The live catalog's tier wins (an admin may have opened or walled the
 * problem); the build-time list answers only before the catalog arrives.
 */
function isProPreview(preview: PublicProblemPreview, catalog: Catalog): boolean {
  const item = catalog.getItem(preview.itemId);
  if (item?.kind === 'problem') return isProOnlyProblem(item);
  return isProProblemId(preview.itemId);
}

function TourStop({ preview, stop }: { preview: PublicProblemPreview; stop: number }) {
  const href = publicMemoryRoomPath(preview.itemId);
  const numeral = String(stop).padStart(2, '0');
  const summaryId = `tour-summary-${preview.itemId}`;
  const room = preview.room;
  const srcSet = room ? publicProblemRoomImageSrcSet(preview.itemId, room.imageUrl) : undefined;
  const avif = publicProblemGalleryAvif(srcSet);
  return (
    <li className="public-gallery__card">
      <a
        className="public-gallery__link"
        href={href}
        aria-label={`${preview.title} room`}
        aria-describedby={summaryId}
      >
        <span
          className={`public-gallery__plate${room ? '' : ' public-gallery__plate--locked'}`}
          data-testid={room ? undefined : 'public-locked-plate'}
        >
          {room ? (
            <picture>
              {avif ? (
                <source media={PUBLIC_PROBLEM_GALLERY_AVIF_MEDIA} srcSet={avif} type="image/avif" />
              ) : null}
              <img
                src={publicProblemRoomImageUrl(preview.itemId, room.imageUrl)}
                srcSet={srcSet}
                sizes={PUBLIC_PROBLEM_GALLERY_IMAGE_SIZES}
                alt=""
                width={room.imageWidth ?? 1376}
                height={room.imageHeight ?? 768}
                loading={stop <= 2 ? 'eager' : 'lazy'}
                fetchPriority={stop === 1 ? 'high' : undefined}
                decoding="async"
              />
            </picture>
          ) : (
            <span className="public-gallery__locked-note">
              <Lock className="w-5 h-5" aria-hidden />
              <span>This room is part of Pro</span>
            </span>
          )}
          <span className="public-gallery__plate-meta">
            <Difficulty value={preview.difficulty} />
            <span className="public-gallery__pattern">{preview.pattern}</span>
            {preview.locked ? (
              <span
                className="public-gallery__pro-badge inline-flex items-center gap-1 text-xs font-semibold text-ink2 bg-panel/85 backdrop-blur-sm px-1.5 py-0.5 rounded border border-edge/60"
                title="LinearPad Pro problem"
                data-testid="public-pro-badge"
              >
                <Lock className="w-3 h-3 text-ink3" aria-hidden />
                <span>Pro</span>
              </span>
            ) : null}
          </span>
        </span>
        <span className="public-gallery__copy">
          <span className="public-gallery__numeral" aria-hidden>
            {numeral}
          </span>
          <span className="public-gallery__pattern-name">{preview.pattern}</span>
          <span className="public-gallery__title">{preview.title}</span>
          <span id={summaryId} className="public-gallery__summary">
            {preview.summary}
          </span>
          {room ? <span className="public-gallery__cue">{room.cue}</span> : null}
          <span className="public-gallery__enter">
            Enter the room <span aria-hidden>→</span>
          </span>
        </span>
      </a>
      <div className="public-gallery__foot">
        <PublicCompanyTags problem={preview.itemId} compact showNames maxVisible={2} />
      </div>
    </li>
  );
}

function HubTable({ previews }: { previews: readonly PublicProblemPreview[] }) {
  return (
    <table className="public-problems-table">
      <thead>
        <tr>
          <th scope="col">Difficulty</th>
          <th scope="col">Problem</th>
          <th scope="col">Pattern</th>
          <th scope="col">
            <span className="sr-only">Open</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {previews.map((preview) => (
          <tr key={preview.itemId}>
            <td>
              <Difficulty value={preview.difficulty} />
            </td>
            <td>
              <div className="flex items-center gap-2">
                <a
                  className="public-problem-row__title"
                  href={publicMemoryRoomPath(preview.itemId)}
                >
                  {preview.title}
                </a>
                {preview.locked ? (
                  <span
                    className="inline-flex items-center gap-1 text-xs font-semibold text-ink3 bg-panel2/60 px-1.5 py-0.5 rounded border border-edge/60 shrink-0"
                    title="LinearPad Pro problem"
                    data-testid="public-table-pro-badge"
                  >
                    <Lock className="w-3 h-3" aria-hidden />
                    <span>Pro</span>
                  </span>
                ) : null}
              </div>
              <p className="public-problem-row__summary">{preview.summary}</p>
              <PublicCompanyTags
                problem={preview.itemId}
                compact
                showNames
                maxVisible={2}
                interactive
              />
            </td>
            <td className="public-problem-row__pattern">{preview.pattern}</td>
            <td>
              <a className="public-problem-row__open" href={publicMemoryRoomPath(preview.itemId)}>
                Enter <span aria-hidden>→</span>
              </a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ProblemsHub({ previews }: { previews: readonly PublicProblemPreview[] }) {
  // The tour is a curated walk, not the library: the lede states the live
  // free count, and the panel counts the tour's own rooms.
  const stats = useSiteStats();
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState<HubDifficulty>('All');
  const [view, setView] = useState<HubView>(readHubView);
  const languageEnabled = useFeatureFlag('memory_language');
  const searchRef = useRef<HTMLInputElement>(null);
  const orderedPreviews = useMemo(
    () => [...previews].sort((left, right) => Number(left.locked) - Number(right.locked)),
    [previews],
  );
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const counts = useMemo(() => {
    const tally = { Easy: 0, Medium: 0, Hard: 0 };
    for (const preview of orderedPreviews) tally[preview.difficulty] += 1;
    return tally;
  }, [orderedPreviews]);

  const visible = useMemo(() => {
    const needle = normalized(query);
    if (!needle) {
      return difficulty === 'All'
        ? orderedPreviews
        : orderedPreviews.filter((p) => p.difficulty === difficulty);
    }
    const tokens = needle.split(/\s+/).filter(Boolean);
    return orderedPreviews.filter((preview) => {
      if (difficulty !== 'All' && preview.difficulty !== difficulty) return false;
      const haystacks = [
        preview.title,
        preview.summary,
        preview.pattern,
        preview.room?.cue ?? '',
      ].map(normalized);
      return tokens.every((token) => haystacks.some((haystack) => haystack.includes(token)));
    });
  }, [difficulty, orderedPreviews, query]);

  const chooseView = (next: HubView) => {
    setView(next);
    inMemoryHubView = next;
    try {
      localStorage.setItem(PUBLIC_PROBLEM_HUB_VIEW_KEY, next);
    } catch {
      // The toggle still works without storage via inMemoryHubView.
    }
  };

  const filtered = difficulty !== 'All' || normalized(query).length > 0;
  const patternCount = new Set(orderedPreviews.map((preview) => preview.pattern)).size;
  const freeRooms = orderedPreviews.filter((preview) => !preview.locked).length;
  const stopById = useMemo(() => {
    const stops = new Map<string, number>();
    orderedPreviews.forEach((preview, index) => stops.set(preview.itemId, index + 1));
    return stops;
  }, [orderedPreviews]);

  return (
    <div className="public-problems-page public-problems-hub" data-testid="public-problems-page">
      <div className="public-problems-inner">
        <header className="public-problems-hero">
          <div className="public-problems-hero__copy">
            <p className="public-problems-eyebrow">{PUBLIC_PROBLEMS_HUB_EYEBROW}</p>
            <h1>{PUBLIC_PROBLEMS_HUB_H1}</h1>
            <p>{buildFreeTierCopy(stats.freeCount, null, null, stats.problemCount).heroLede}</p>
            <p className="public-problems-tour">{PUBLIC_PROBLEMS_HUB_TOUR}</p>
            <p className="public-problems-access">{FREE_PROBLEMS_PROMISE}</p>
          </div>
          <div className="public-problems-hero__side">
            {languageEnabled ? (
              <a className="public-problems-course-link" href="/learn/memory-language">
                {PUBLIC_PROBLEMS_HUB_LANGUAGE_CTA} <span aria-hidden>→</span>
              </a>
            ) : null}
            <dl className="public-problems-stats" aria-label="Tour at a glance">
              <div>
                <dt>Tour · Free</dt>
                <dd>
                  {previews.length} · {freeRooms}
                </dd>
              </div>
              <div>
                <dt>Patterns</dt>
                <dd>{patternCount}</dd>
              </div>
              <div>
                <dt>Easy · Med · Hard</dt>
                <dd>
                  {counts.Easy} · {counts.Medium} · {counts.Hard}
                </dd>
              </div>
            </dl>
          </div>
        </header>

        <div className="public-problems-toolbar" role="group" aria-label="Filter the gallery">
          <label className="public-problems-search">
            <span className="sr-only">Search problems</span>
            <svg viewBox="0 0 20 20" aria-hidden focusable="false">
              <circle
                cx="8.5"
                cy="8.5"
                r="5.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M13 13l4.5 4.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <input
              ref={searchRef}
              type="search"
              placeholder="Search a problem, pattern or cue…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || query.length === 0) return;
                event.preventDefault();
                setQuery('');
              }}
              autoComplete="off"
            />
            <span className="public-problems-search__kbd" aria-hidden title="Press / to focus">
              /
            </span>
          </label>
          <div className="public-problems-segment" role="radiogroup" aria-label="Difficulty">
            {HUB_DIFFICULTIES.map((level) => (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={difficulty === level}
                className={difficulty === level ? 'is-active' : undefined}
                onClick={() => setDifficulty(level)}
              >
                {level}
                {level !== 'All' ? <small>{counts[level]}</small> : null}
              </button>
            ))}
          </div>
          <div
            className="public-problems-segment public-problems-view"
            role="radiogroup"
            aria-label="View"
          >
            <button
              type="button"
              role="radio"
              aria-checked={view === 'gallery'}
              className={view === 'gallery' ? 'is-active' : undefined}
              onClick={() => chooseView('gallery')}
            >
              <svg viewBox="0 0 16 16" aria-hidden focusable="false">
                <rect x="1" y="1" width="6" height="6" rx="1.2" />
                <rect x="9" y="1" width="6" height="6" rx="1.2" />
                <rect x="1" y="9" width="6" height="6" rx="1.2" />
                <rect x="9" y="9" width="6" height="6" rx="1.2" />
              </svg>
              Gallery
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={view === 'list'}
              className={view === 'list' ? 'is-active' : undefined}
              onClick={() => chooseView('list')}
            >
              <svg viewBox="0 0 16 16" aria-hidden focusable="false">
                <rect x="1" y="2" width="14" height="2.4" rx="1" />
                <rect x="1" y="6.8" width="14" height="2.4" rx="1" />
                <rect x="1" y="11.6" width="14" height="2.4" rx="1" />
              </svg>
              List
            </button>
          </div>
          <p className="public-problems-count" role="status">
            {filtered
              ? `${visible.length} of ${countLabel(previews.length, 'room')}`
              : countLabel(previews.length, 'room')}
          </p>
        </div>

        <section aria-label="Pattern tour">
          {visible.length === 0 ? (
            <div className="public-problems-empty" role="region" aria-label="No matches found">
              <span className="public-problems-empty__icon" aria-hidden>
                <SearchX className="h-6 w-6 text-accent" />
              </span>
              <strong>No room matches that.</strong>
              <p>
                Try searching by pattern like “sliding window” or “two pointers”, or clear the
                filters.
              </p>
              <button
                type="button"
                className="public-problems-empty__btn"
                onClick={() => {
                  setQuery('');
                  setDifficulty('All');
                }}
              >
                Clear filters
              </button>
            </div>
          ) : view === 'list' ? (
            <HubTable previews={visible} />
          ) : (
            <ul className="public-gallery">
              {visible.map((preview) => (
                <TourStop
                  key={preview.itemId}
                  preview={preview}
                  stop={stopById.get(preview.itemId) ?? 1}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

/** The Memory House URL for a room target — where anything a problem path cannot carry goes. */
function memoryHouseUrl(target: Parameters<MemoryRoomsUrlHost['write']>[0]): string {
  return buildAppUrl('memory-rooms', memoryRoomsHashBody(target));
}

/**
 * With the Memory House switched off (or no workspace navigation to hand off
 * through), a curated pattern still goes to the house route, whose own gate
 * explains what is unavailable.
 */
function OpenMemoryRoom({ itemId }: { itemId: string }) {
  const nav = useOptionalWorkspaceNavigation();
  useEffect(() => {
    if (nav) {
      nav.enterMemoryRooms(itemId, { replace: true });
      return;
    }
    const target = memoryHouseUrl({ problemId: itemId, view: 'room' });
    if (`${location.pathname}${location.search}${location.hash}` !== target) {
      location.replace(target);
    }
  }, [itemId, nav]);
  return (
    <div className="public-problems-page" data-testid="public-problems-page">
      <RouteFallback variant="page" label="Opening the memory room" />
    </div>
  );
}

/**
 * A curated problem's walkable room, rendered AT `/learn/problems/{id}`.
 *
 * This used to redirect to `/learn/memory-rooms#p/{id}`: a second route boot
 * (auth, site config and billing fetched again) and, for search engines, every
 * problem URL collapsing into the one Memory House URL, since the fragment is
 * ignored. The room now renders here, under this URL's own canonical and title.
 * Walking to another curated room stays on its problem path; a comparison, a
 * scoped or due walk, or a room without a public page hands off to the Memory
 * House, whose hash grammar can carry it. Old `#p/{id}` links keep working
 * there unchanged.
 */
function PublicProblemRoom({ previews }: { previews: readonly PublicProblemPreview[] }) {
  const nav = useOptionalWorkspaceNavigation();
  const latest = useRef({ nav, previews });
  latest.current = { nav, previews };
  const hostRef = useRef<MemoryRoomsUrlHost | null>(null);
  if (!hostRef.current) {
    hostRef.current = {
      read() {
        const id = readPublicProblemItemId();
        return typeof id === 'string' ? { problemId: canonicalItemId(id), view: 'room' } : null;
      },
      write(target, { replace }) {
        const { nav: navigation, previews: current } = latest.current;
        const id = target.problemId?.trim();
        if (id && isPlainMemoryRoomTarget(target) && current.some((p) => p.itemId === id)) {
          (replace ? replaceAppUrl : pushAppUrl)(publicProblemPath(id));
          return;
        }
        const url = memoryHouseUrl(target);
        if (!navigation) {
          location.assign(url);
          return;
        }
        if (replace) replaceAppUrl(url);
        navigation.navigateToAppUrl(url);
      },
    };
  }
  const host = hostRef.current;
  // Bound during render, not in an effect: when the room chunk is already
  // loaded, the walk reads its first door in this same render pass.
  bindMemoryRoomsUrlHost(host);
  useEffect(() => bindMemoryRoomsUrlHost(host), [host]);
  return (
    <Suspense
      fallback={
        <div className="public-problems-page" data-testid="public-problems-page">
          <RouteFallback variant="page" label="Opening the memory room" />
        </div>
      }
    >
      <RoomCatalogProvider>
        <MemoryRoomsSurface />
      </RoomCatalogProvider>
    </Suspense>
  );
}

type StatementState = Readonly<{
  itemId: string;
  statement?: PublicStatement;
  brief?: ReadTierPublicBrief;
}>;

function usePublishedStatement(itemId: string | null): StatementState | null {
  const [state, setState] = useState<StatementState | null>(null);
  useEffect(() => {
    if (!itemId) return;
    let cancelled = false;
    // One metadata shard and one brief shard, not every published problem.
    const briefLookup = import('@/content/readTierPublicBriefLookup');
    // Nearly every statement's brief is filed under its own id, so that shard
    // loads alongside the metadata instead of after it.
    void briefLookup.then((briefs) => briefs.loadReadTierPublicBrief(itemId)).catch(() => {});
    void Promise.all([
      import('@/content/_generated/publicProblemStatementMetadataShards').then((metadata) =>
        metadata.loadPublishedStatementMetadata(itemId),
      ),
      briefLookup,
    ])
      .then(async ([entry, briefs]) => {
        const brief = entry ? await briefs.loadReadTierPublicBrief(entry.briefKey) : undefined;
        return { entry, brief };
      })
      .then(
        ({ entry, brief }) => {
          const text = brief?.statements[0]?.trim();
          const statement =
            entry && text
              ? {
                  itemId: entry.itemId,
                  title: entry.title,
                  ...(entry.difficulty ? { difficulty: entry.difficulty } : {}),
                  ...(entry.course ? { course: entry.course } : {}),
                  statement: text,
                }
              : undefined;
          if (!cancelled) {
            setState({
              itemId,
              ...(statement ? { statement } : {}),
              ...(brief ? { brief } : {}),
            });
          }
        },
        () => {
          if (!cancelled) setState({ itemId });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [itemId]);
  return itemId && state?.itemId === itemId ? state : null;
}

function StatementDetail({
  statement,
  brief,
  previews,
}: {
  statement: PublicStatement;
  brief: ReadTierPublicBrief;
  previews: readonly PublicProblemPreview[];
}) {
  const studioParams = new URLSearchParams({ item: statement.itemId, focus: 'problem' });
  const freeRooms = previews.filter((preview) => !preview.locked);
  const courseRooms = freeRooms
    .filter((preview) => preview.pattern === statement.course?.title)
    .slice(0, 3);
  const rooms = courseRooms.length ? courseRooms : freeRooms.slice(0, 3);
  const exampleResultLabel = /\breturns? (?:nothing|void)\b/i.test(statement.statement)
    ? 'After the call'
    : 'Output';
  return (
    <div className="public-problems-page public-problem-detail" data-testid="public-problems-page">
      <div className="public-problems-inner">
        <nav className="public-problem-breadcrumbs" aria-label="Breadcrumb">
          <a href="/learn/problems">{MEMORY_GALLERY_LABEL}</a>
          {statement.course?.path ? (
            <>
              <span aria-hidden>/</span>
              <a href={statement.course.path}>{statement.course.title}</a>
            </>
          ) : null}
          <span aria-hidden>/</span>
          <span aria-current="page">{statement.title}</span>
        </nav>

        <header className="public-problem-detail__header">
          <div className="public-problem-detail__meta">
            {statement.difficulty ? (
              <Difficulty value={statement.difficulty as PublicProblemPreview['difficulty']} />
            ) : null}
            {statement.course ? <span>{statement.course.title}</span> : null}
          </div>
          <h1>{statement.title}</h1>
          <PublicCompanyTags problem={statement.itemId} compact interactive />
          <p>{statement.statement}</p>
          <div className="public-problem-detail__actions">
            <SharePageButton
              surface="learning_problem"
              showSocialOptions
              title={`${statement.title} — interview problem`}
              text={`${statement.title}: read the problem and its memory room free on LinearBits.`}
              url={publicProblemPath(statement.itemId)}
            />
            <ProblemScratchButton
              itemId={statement.itemId}
              itemTitle={statement.title}
              variant="public"
            />
          </div>
        </header>

        {brief.cases.length ? (
          <section className="public-problem-examples" aria-labelledby="public-examples-heading">
            <h2 id="public-examples-heading">Examples</h2>
            {brief.cases.map((example) => (
              <div className="public-problem-example" key={example.label}>
                <h3>{example.label}</h3>
                <pre>
                  <code>{example.input}</code>
                </pre>
                {example.output ? (
                  <p>
                    <strong>{exampleResultLabel}:</strong> <code>{example.output}</code>
                  </p>
                ) : null}
              </div>
            ))}
          </section>
        ) : null}

        <section className="public-problem-recall" aria-labelledby="public-open-heading">
          <p className="public-problems-eyebrow">Solve it</p>
          <h2 id="public-open-heading">Rebuild it in the studio</h2>
          <p>{FREE_PROBLEMS_PROMISE}</p>
          <div className="public-problem-recall__actions">
            <a className="is-primary" href={`/learn/studio?${studioParams.toString()}`}>
              Open the problem
            </a>
            {statement.course?.path ? (
              <a href={statement.course.path}>More {statement.course.title} problems</a>
            ) : null}
          </div>
        </section>

        <aside className="public-problem-related" aria-labelledby="related-problems-heading">
          <div>
            <p className="public-problems-eyebrow">No account needed</p>
            <h2 id="related-problems-heading">Walk a free room</h2>
          </div>
          <ul>
            {rooms.map((item) => (
              <li key={item.itemId}>
                <a href={publicMemoryRoomPath(item.itemId)}>
                  <span>{item.title}</span>
                  <small>{item.pattern}</small>
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

/**
 * Mounted only once the page knows what it is showing. While a statement page
 * waits on the published statement data, the server-rendered head (canonical,
 * index,follow) must stay untouched rather than flash `noindex`.
 */
function PageSeo({ options }: { options: UsePageSeoOptions }) {
  usePageSeo(options);
  return null;
}

function PublicProblemsContent({
  itemId,
  previews,
}: {
  itemId: string | null | undefined;
  previews: readonly PublicProblemPreview[];
}) {
  const preview =
    typeof itemId === 'string'
      ? (previews.find((candidate) => candidate.itemId === itemId) ?? null)
      : null;
  const lookupId = typeof itemId === 'string' && !preview ? itemId : null;
  const statementState = usePublishedStatement(lookupId);
  const statement = statementState?.statement;
  const pending = Boolean(lookupId) && !statementState;
  const missing = itemId === undefined || (Boolean(lookupId) && !pending && !statement);
  const route = seoRoute('learn-problems');
  const origin = publicAppUrl();
  const roomsEnabled = useFeatureFlag('memory_rooms');
  const seo = useMemo<UsePageSeoOptions | null>(() => {
    if (pending) return null;
    // The same head the crawler shell for this path carries.
    if (preview) return buildPublicProblemsSeo({ origin, route, previews, preview });
    if (statement) return buildPublicStatementSeo({ origin, route, statement });
    return buildPublicProblemsSeo({
      origin,
      route,
      previews,
      ...(missing ? { missing: true } : {}),
    });
  }, [missing, origin, pending, preview, previews, route, statement]);
  useAppHeader({ title: preview?.title ?? statement?.title ?? MEMORY_GALLERY_LABEL });

  const head = seo ? <PageSeo options={seo} /> : null;
  if (preview) {
    if (!roomsEnabled) return <OpenMemoryRoom itemId={preview.itemId} />;
    return (
      <>
        {head}
        <PublicProblemRoom previews={previews} />
      </>
    );
  }
  // NotFoundPanel writes its own noindex head.
  if (missing) return <NotFoundPanel message="This public problem does not exist." />;
  if (pending) {
    // The route loader's shape, held until the statement data lands.
    return (
      <div className="public-problems-page" data-testid="public-problems-page" aria-busy="true">
        <RouteFallback variant="page" />
      </div>
    );
  }
  return (
    <>
      {head}
      {statement && statementState?.brief ? (
        <StatementDetail
          key={statement.itemId}
          statement={statement}
          brief={statementState.brief}
          previews={previews}
        />
      ) : (
        <ProblemsHub previews={previews} />
      )}
    </>
  );
}

export function PublicProblemsPage() {
  const segment = usePublicProblemSegment();
  const previews = usePublicProblemPreviews();
  const itemId = typeof segment === 'string' ? itemIdForPublicProblemSlug(segment) : segment;
  const canonicalId = typeof itemId === 'string' ? canonicalItemId(itemId) : itemId;
  if (typeof canonicalId === 'string' && previews.some((p) => p.itemId === canonicalId)) {
    // Start the room chunks alongside this page's, not after it renders.
    void prefetchMemoryRoomsPage();
    void prefetchCatalogProvider();
  }
  useEffect(() => {
    // One address per problem: a legacy id, or an id now published under a
    // slug, moves to that problem's own path (the server 301s the cold load).
    if (typeof canonicalId === 'string' && segment !== publicProblemSlug(canonicalId)) {
      replaceAppUrl(`${publicProblemPath(canonicalId)}${location.search}${location.hash}`);
    }
  }, [segment, canonicalId]);
  return <PublicProblemsContent itemId={canonicalId} previews={previews} />;
}
