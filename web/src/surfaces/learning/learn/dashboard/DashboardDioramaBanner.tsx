import { CompassIcon, DoorOpenIcon, PlayIcon } from 'lucide-react';
import { MEMORY_DIORAMA_ASSETS } from '@/lib/memory/memoryDioramaCatalog';
import './dashboard-diorama.css';

export interface DashboardDioramaBannerProps {
  readonly memoryEnabled: boolean;
  readonly onOpenMemoryHub: () => void;
  readonly onOpenMemoryHouse: () => void;
  readonly onOpenRecall: () => void;
  readonly onOpenDaily?: (() => void) | undefined;
  readonly dueCount?: number | undefined;
  readonly streak?: number | undefined;
}

/**
 * Tactile Warm Archival Diorama entrance banner and 3-wing study gateway
 * strip for the My Learning dashboard. Uses locally optimized WebP 1:12
 * stop-motion plates from `/assets/memory-diorama/hubs/`.
 */
export function DashboardDioramaBanner({
  memoryEnabled,
  onOpenMemoryHub,
  onOpenMemoryHouse,
  onOpenRecall,
  onOpenDaily,
  dueCount = 0,
  streak = 0,
}: DashboardDioramaBannerProps) {
  return (
    <section className="dash-diorama" aria-label="Memory workshop gateways">
      <div className="dash-diorama__hero">
        <div className="dash-diorama__hero-media" aria-hidden="true">
          <img
            src={MEMORY_DIORAMA_ASSETS.dashboardWorkshop}
            alt=""
            loading="eager"
            decoding="async"
          />
        </div>
        <div className="dash-diorama__hero-scrim" aria-hidden="true" />
        <div className="dash-diorama__hero-copy">
          <span className="dash-diorama__kicker">
            {streak > 0 ? `Study bench · ${streak}-day streak` : 'The Memory Workshop'}
          </span>
          <h2 className="dash-diorama__title">Step into a room, leave with the pattern</h2>
          <p className="dash-diorama__lede">
            Walk handcrafted 1:12 palace wings, test visual paradoxes, and keep every invariant
            fresh before interview day.
          </p>
          <div className="dash-diorama__actions">
            {memoryEnabled ? (
              <button
                type="button"
                tabIndex={0}
                className="dash-diorama__btn is-primary"
                onClick={onOpenMemoryHub}
              >
                <CompassIcon size={14} aria-hidden="true" />
                <span>Explore 10 Palace Wings</span>
              </button>
            ) : null}
            {onOpenDaily ? (
              <button
                type="button"
                tabIndex={0}
                className="dash-diorama__btn"
                onClick={onOpenDaily}
              >
                <PlayIcon size={14} aria-hidden="true" />
                <span>Continue today’s focus</span>
              </button>
            ) : memoryEnabled ? (
              <button
                type="button"
                tabIndex={0}
                className="dash-diorama__btn"
                onClick={onOpenMemoryHouse}
              >
                <DoorOpenIcon size={14} aria-hidden="true" />
                <span>Open Memory House</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {memoryEnabled ? (
        <div className="dash-diorama__gates">
          <button
            type="button"
            tabIndex={0}
            className="dash-diorama__gate"
            onClick={onOpenDaily ?? onOpenMemoryHub}
          >
            <span className="dash-diorama__gate-thumb" aria-hidden="true">
              <img
                src={MEMORY_DIORAMA_ASSETS.dashboardDailyRitual}
                alt=""
                loading="lazy"
                decoding="async"
              />
            </span>
            <span className="dash-diorama__gate-meta">
              <span className="dash-diorama__gate-title">Daily study ritual</span>
              <span className="dash-diorama__gate-desc">One focused room &amp; code rebuild</span>
            </span>
          </button>

          <button type="button" tabIndex={0} className="dash-diorama__gate" onClick={onOpenRecall}>
            <span className="dash-diorama__gate-thumb" aria-hidden="true">
              <img
                src={MEMORY_DIORAMA_ASSETS.dashboardRecallVault}
                alt=""
                loading="lazy"
                decoding="async"
              />
            </span>
            <span className="dash-diorama__gate-meta">
              <span className="dash-diorama__gate-title">Spaced recall vault</span>
              <span className="dash-diorama__gate-desc">
                {dueCount > 0
                  ? `${dueCount} ${dueCount === 1 ? 'review' : 'reviews'} ready now`
                  : 'Mind maps & 0–Z peg studio'}
              </span>
            </span>
          </button>

          <button
            type="button"
            tabIndex={0}
            className="dash-diorama__gate"
            onClick={onOpenMemoryHouse}
          >
            <span className="dash-diorama__gate-thumb" aria-hidden="true">
              <img
                src={MEMORY_DIORAMA_ASSETS.dashboardPalaceFoyer}
                alt=""
                loading="lazy"
                decoding="async"
              />
            </span>
            <span className="dash-diorama__gate-meta">
              <span className="dash-diorama__gate-title">Memory Palace Foyer</span>
              <span className="dash-diorama__gate-desc">Walk 380+ rooms door to door</span>
            </span>
          </button>
        </div>
      ) : null}
    </section>
  );
}
