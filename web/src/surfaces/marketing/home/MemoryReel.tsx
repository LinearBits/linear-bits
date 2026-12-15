import { useEffect, useRef } from 'react';
import { ArrowRight, Play } from 'lucide-react';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import { CtaLink } from './landingLinks';
import { HOME_HREFS, SCENE_SHOTS, type SceneShot } from './homeContent';
import { HandArrow } from './HandArrow';

/** Plays a muted loop only while it is on screen; reduced motion keeps the poster. */
function ReelVideo({ shot, reducedMotion }: { shot: SceneShot; reducedMotion: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || reducedMotion || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) void video.play().catch(() => undefined);
          else video.pause();
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [reducedMotion]);
  return (
    <video
      ref={ref}
      className="lp-reel__media"
      src={shot.video}
      poster={shot.image}
      muted
      loop
      playsInline
      preload="none"
      aria-hidden
      tabIndex={-1}
    />
  );
}

function Shot({
  shot,
  reducedMotion,
  copy,
}: {
  shot: SceneShot;
  reducedMotion: boolean;
  copy: boolean;
}) {
  return (
    <li className="lp-reel__shot" aria-hidden={copy || undefined}>
      {shot.video && !copy ? (
        <ReelVideo shot={shot} reducedMotion={reducedMotion} />
      ) : (
        <img
          className="lp-reel__media"
          src={shot.image}
          alt={copy ? '' : `${shot.title} — memory scene for ${shot.pattern}`}
          loading="lazy"
          decoding="async"
          width={640}
          height={360}
        />
      )}
      {shot.video ? (
        <span className="lp-reel__live" aria-hidden>
          <Play className="h-3 w-3" /> moving scene
        </span>
      ) : null}
      <span className="lp-reel__cap">
        <b>{shot.title}</b>
        <small>{shot.pattern}</small>
      </span>
    </li>
  );
}

export function MemoryReel({ roomsEnabled }: { roomsEnabled: boolean }) {
  const reducedMotion = useReducedMotion();
  return (
    <section className="lp-band lp-memory" id="memory" aria-labelledby="lp-memory-title">
      <div className="lp-wrap lp-memory__head">
        <div>
          <p className="lp-kick lp-kick--amber">Memory Language</p>
          <h2 id="lp-memory-title">
            What’s inside a <span className="lp-hl">Memory Room</span>?
          </h2>
        </div>
        <div className="lp-memory__side">
          <p>
            In Two Sum, a cabinet stands in for a hash map. Picture checking a drawer before you
            file the next number. That’s the order your code needs to follow.
          </p>
          <p className="lp-memory__links">
            {roomsEnabled ? (
              <CtaLink
                href={HOME_HREFS.rooms}
                className="lp-btn lp-btn--amber"
                ariaLabel="Browse Memory Rooms"
              >
                Browse Memory Rooms <ArrowRight className="h-4 w-4" aria-hidden />
              </CtaLink>
            ) : null}
            <CtaLink
              href={HOME_HREFS.whyYouForget}
              className="lp-textlink"
              ariaLabel="Why you forget solutions"
            >
              Why you forget solutions
            </CtaLink>
          </p>
        </div>
        <span className="lp-note lp-note--reel" aria-hidden>
          real scenes from the app
          <HandArrow variant="down-right" />
        </span>
      </div>
      <div className="lp-reel" data-paused={reducedMotion ? '' : undefined}>
        <ul className="lp-reel__track" aria-label="Memory scenes">
          {SCENE_SHOTS.map((shot) => (
            <Shot key={shot.id} shot={shot} reducedMotion={reducedMotion} copy={false} />
          ))}
          {/* The second set makes the loop seamless; screen readers skip it. */}
          {SCENE_SHOTS.map((shot) => (
            <Shot key={`${shot.id}-copy`} shot={shot} reducedMotion={reducedMotion} copy />
          ))}
        </ul>
      </div>
    </section>
  );
}
