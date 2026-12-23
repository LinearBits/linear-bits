import { useEffect, useRef, useState } from 'react';
import { ArrowRightIcon, PauseIcon, PlayIcon, SparklesIcon } from 'lucide-react';
import { BIGO_CITY_CAST_SUMMARY } from '@/lib/memory/bigOCityCastSummary';
import { cn } from '@/lib/utils/cn';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';
import { LandingLink } from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import { useRevealOnScroll } from './useStudioMotion';

interface ReelPlate {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly tag: string;
  readonly tintClass: string;
  readonly image: string;
  readonly videoSrc?: string;
  readonly alt: string;
  readonly href: string;
}

const REEL_PLATES: readonly ReelPlate[] = [
  {
    id: 'bfs-motion',
    title: "Gigabyte's Ripples",
    subtitle: 'BFS Level Order',
    tag: 'Motion Room',
    tintClass: 'lb-tint-pill--emerald',
    image: '/assets/landing/hero-bfs-gigabyte.jpg',
    videoSrc: '/assets/landing/hero-bfs-gigabyte.mp4',
    alt: 'Gigabyte Ripples motion room illustrating concentric BFS queue rings',
    href: '/learn/memory',
  },
  {
    id: 'two-sum-cabinet',
    title: 'The Shared Cabinet',
    subtitle: 'Hash Map Lookup',
    tag: 'Diorama Room',
    tintClass: 'lb-tint-pill--sky',
    image: '/assets/landing/two-sum-cabinet-1200.webp',
    alt: 'Two Sum Shared Cabinet 1:12 miniature diorama with indexed complement drawers',
    href: '/learn/studio?item=prep-arrays-two-sum',
  },
  {
    id: 'backtracking-motion',
    title: 'Decision Quest',
    subtitle: 'Backtracking & Undo',
    tag: 'Motion Room',
    tintClass: 'lb-tint-pill--violet',
    image: '/assets/landing/hero-backtracking-quest.webp',
    videoSrc: '/assets/landing/hero-backtracking-quest.mp4',
    alt: 'Backtracking Decision Quest motion room with branching doorways',
    href: '/learn/dojo',
  },
  {
    id: 'sorted-caliper',
    title: 'Sorted Caliper Hall',
    subtitle: 'Two Pointers',
    tag: 'Diorama Room',
    tintClass: 'lb-tint-pill--amber',
    image: '/assets/landing/hero-two-pointers-hall.webp',
    alt: 'Sorted Caliper Hall miniature showing inward converging pointers',
    href: '/learn/studio?item=two-sum-sorted',
  },
  {
    id: 'dfs-bridges',
    title: 'Graph Bridges',
    subtitle: 'DFS Cut Edges',
    tag: 'Field Guide',
    tintClass: 'lb-tint-pill--emerald',
    image: '/assets/memory-language/guide/graph-bridge-v1.webp',
    alt: 'Corkboard graph bridge miniature where one red thread joins two triangles',
    href: '/learn/memory/rooms',
  },
  {
    id: 'a-star',
    title: 'Heuristic Beacon',
    subtitle: 'A* Shortest Path',
    tag: 'Field Guide',
    tintClass: 'lb-tint-pill--sky',
    image: '/assets/memory-language/guide/a-star-v1.webp',
    alt: 'A-star wooden maze diorama with admissible heuristic gold beacon',
    href: '/learn/memory',
  },
  {
    id: 'alien-wheel',
    title: 'Dependency Wheel',
    subtitle: 'Topological Sort',
    tag: 'Scene Book',
    tintClass: 'lb-tint-pill--violet',
    image: '/assets/scene-book/alien-dictionary-zero-indegree-w-wheel-v3.webp',
    alt: 'Alien Dictionary zero-indegree wheel releasing ordered letters',
    href: '/learn/memory/rooms',
  },
  {
    id: 'bellman-ford',
    title: 'Edge Relaxation',
    subtitle: 'Bellman-Ford',
    tag: 'Field Guide',
    tintClass: 'lb-tint-pill--coral',
    image: '/assets/memory-language/guide/bellman-ford-v1.webp',
    alt: 'Weighted graph relaxation corkboard diorama with glowing shorter path',
    href: '/learn/map/algorithms',
  },
  {
    id: 'sql-window',
    title: 'Window Ranking',
    subtitle: 'SQL Analytics',
    tag: 'Tech Prep',
    tintClass: 'lb-tint-pill--amber',
    image: '/assets/memory-language/guide/sql-window-rank-v1.webp',
    alt: 'SQL window rank visual field-guide plate for Senior and Staff interviews',
    href: '/learn/tech',
  },
  {
    id: 'waterworks',
    title: 'Array Waterworks',
    subtitle: 'Type-Along Story',
    tag: 'Lab Panel',
    tintClass: 'lb-tint-pill--emerald',
    image: '/assets/typealong/array-waterworks-panels.webp',
    alt: 'Illustrated Array Waterworks multi-panel story from interactive labs',
    href: '/experiments',
  },
];

function ReelCard({
  plate,
  viewer,
  paused,
  duplicate = false,
}: {
  readonly plate: ReelPlate;
  readonly viewer: LandingViewerState;
  readonly paused: boolean;
  readonly duplicate?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playingPreview, setPlayingPreview] = useState(false);

  const href =
    plate.href === '/experiments' && !viewer.canOpenExperiments
      ? '/learn/memory/recall'
      : plate.href === '/learn/tech' && !viewer.canOpenTech
        ? '/learn/map/design'
        : plate.href === '/learn/dojo' && !viewer.canOpenDojo
          ? '/learn/map/algorithms'
          : plate.href === '/learn/memory' && !viewer.canOpenMemoryLanguage
            ? '/learn/map/algorithms'
            : plate.href;

  const startPreview = () => {
    if (!plate.videoSrc || paused || readReducedMotion()) return;
    setPlayingPreview(true);
    const el = videoRef.current;
    if (el) void el.play().catch(() => {});
  };

  const stopPreview = () => {
    setPlayingPreview(false);
    const el = videoRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
  };

  return (
    <a
      href={href}
      tabIndex={duplicate ? -1 : undefined}
      aria-hidden={duplicate || undefined}
      onMouseEnter={startPreview}
      onMouseLeave={stopPreview}
      onFocus={startPreview}
      onBlur={stopPreview}
      className="lb-reel-card group"
    >
      <div className="lb-reel-card__media">
        <img
          src={plate.image}
          alt={duplicate ? '' : plate.alt}
          width={480}
          height={300}
          loading="lazy"
          decoding="async"
          className={cn(
            'lb-reel-card__img',
            plate.id === 'bfs-motion' && 'scale-[1.22] origin-[100%_55%]',
          )}
        />
        {plate.videoSrc && !duplicate && (
          <video
            ref={videoRef}
            muted
            loop
            playsInline
            preload="none"
            poster={plate.image}
            aria-hidden="true"
            className={cn('lb-reel-card__video', playingPreview && 'is-playing')}
          >
            <source src={plate.videoSrc} type="video/mp4" />
          </video>
        )}
        <div className="lb-reel-card__scrim bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
        <div className="lb-reel-card__top">
          <span className={cn('lb-tint-pill lb-reel-card__tag', plate.tintClass)}>
            {plate.videoSrc && <PlayIcon className="size-2.5 fill-current" aria-hidden="true" />}
            {plate.tag}
          </span>
        </div>
        <div className="lb-reel-card__meta">
          <p className="lb-reel-card__title text-white">{plate.title}</p>
          <p className="lb-reel-card__sub text-white/80">{plate.subtitle}</p>
        </div>
      </div>
    </a>
  );
}

export function WorkShowcaseReel({ viewer }: { readonly viewer: LandingViewerState }) {
  const { ref, revealed } = useRevealOnScroll<HTMLElement>(0.05);
  const [paused, setPaused] = useState(() => readReducedMotion());
  const [inView, setInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible',
  );
  const castHref = viewer.canOpenMemoryLanguage ? '/learn/memory' : '/learn/map/algorithms';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), {
      threshold: 0.01,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);

  const effectivelyPaused = paused || !inView || !pageVisible;

  return (
    <section
      ref={ref}
      id="craft-reel"
      aria-labelledby="craft-reel-title"
      data-revealed={revealed ? 'true' : 'false'}
      className="lb-reel-band lb-reveal-block"
    >
      <div className="lb-landing__container mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-xl">
          <p className="lb-eyebrow">
            <SparklesIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Handcrafted gallery</span>
          </p>
          <h2 id="craft-reel-title" className="lb-sechead__title">
            Every algorithm gets a real room, motion guide, and cast member
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            aria-pressed={paused}
            onClick={() => setPaused((was) => !was)}
            className="lb-btn lb-btn--ghost lb-btn--sm"
          >
            {paused ? (
              <>
                <PlayIcon className="size-3.5" aria-hidden="true" />
                <span>Play reel</span>
              </>
            ) : (
              <>
                <PauseIcon className="size-3.5" aria-hidden="true" />
                <span>Pause reel</span>
              </>
            )}
          </button>
          <LandingLink href={castHref} className="lb-btn lb-btn--subtle lb-btn--sm">
            <span>Browse all rooms</span>
            <ArrowRightIcon className="size-3.5" aria-hidden="true" />
          </LandingLink>
        </div>
      </div>

      <div className={cn('lb-marquee', effectivelyPaused && 'is-paused')}>
        <div className="lb-marquee__track">
          {REEL_PLATES.map((plate) => (
            <ReelCard key={plate.id} plate={plate} viewer={viewer} paused={effectivelyPaused} />
          ))}
          {REEL_PLATES.map((plate) => (
            <ReelCard
              key={`${plate.id}-dup`}
              plate={plate}
              viewer={viewer}
              paused={effectivelyPaused}
              duplicate
            />
          ))}
        </div>
      </div>

      <div
        className={cn('lb-marquee lb-marquee--reverse mt-3.5', effectivelyPaused && 'is-paused')}
      >
        <div className="lb-marquee__track lb-marquee__track--slow">
          {BIGO_CITY_CAST_SUMMARY.map((guide) => (
            <LandingLink key={guide.id} href={castHref} className="lb-cast-chip">
              <span className="size-6 shrink-0 overflow-hidden rounded-full border border-border-default bg-surface-100">
                <img
                  src={guide.portraitThumb}
                  alt=""
                  width={28}
                  height={28}
                  loading="lazy"
                  decoding="async"
                  className={cn(
                    'size-full object-cover object-top',
                    guide.id === 'buffer' && 'scale-[1.42] origin-[50%_18%]',
                  )}
                />
              </span>
              <span className="font-semibold text-foreground">{guide.name}</span>
              <span className="text-foreground-lighter">{guide.district}</span>
            </LandingLink>
          ))}
          {BIGO_CITY_CAST_SUMMARY.map((guide) => (
            <a
              key={`${guide.id}-dup`}
              href={castHref}
              tabIndex={-1}
              aria-hidden="true"
              className="lb-cast-chip"
            >
              <span className="size-6 shrink-0 overflow-hidden rounded-full border border-border-default bg-surface-100">
                <img
                  src={guide.portraitThumb}
                  alt=""
                  width={28}
                  height={28}
                  loading="lazy"
                  decoding="async"
                  className={cn(
                    'size-full object-cover object-top',
                    guide.id === 'buffer' && 'scale-[1.42] origin-[50%_18%]',
                  )}
                />
              </span>
              <span className="font-semibold text-foreground">{guide.name}</span>
              <span className="text-foreground-lighter">{guide.district}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
