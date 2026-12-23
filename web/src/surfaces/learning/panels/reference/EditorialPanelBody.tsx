import { BookOpenIcon, TriangleAlertIcon } from 'lucide-react';
import {
  calibratedDifficulty,
  difficultyDrivers,
  difficultyProvenanceLine,
} from '@/content/difficultyMeta';
import { useCanvasStatic, Chip, EmptyState } from '@/surfaces/collaboration/canvas';
import { editorialFor } from './problemEditorials';

/** Signed signal weight rendered the way a learner reads it: +2 / −1. */
function signedWeight(weight: number): string {
  return weight > 0 ? `+${weight}` : String(weight);
}

/**
 * Calibrated difficulty strip.
 *
 * Kept next to the editorial because it answers the same question — "how hard is
 * this, and why" — and because 338 of the 381 catalog problems inherit "Medium"
 * from an importer default, so the rating alone is not trustworthy on its own.
 * A level the source supplied says so and shows no derivation; an estimated one
 * lists the signals that moved it.
 */
const DIFFICULTY_SOURCE_LABEL = {
  reviewed: 'Reviewed',
  authored: 'Source',
  derived: 'Estimated',
} as const;

function DifficultyCalibration({ item }: { item: { id: string; pluginId?: string | undefined } }) {
  const calibration = calibratedDifficulty(item);
  if (!calibration) return null;
  const provenance = difficultyProvenanceLine(calibration);
  const drivers = difficultyDrivers(calibration);
  return (
    <section className="editorial-panel__calibration">
      <header>
        <Chip tone={calibration.source === 'derived' ? 'accent' : 'good'}>{calibration.level}</Chip>
        {/* Says which of the two it is *and* what it rates — the level chip on
            its own reads as a stray "Hard". */}
        <span className="editorial-panel__source">
          {DIFFICULTY_SOURCE_LABEL[calibration.source]} difficulty
        </span>
      </header>
      <p>{provenance}</p>
      {drivers.length > 0 && (
        <ul className="editorial-panel__drivers">
          {drivers.map((driver) => (
            <li key={driver.key}>
              <span>{driver.label}</span>
              <strong>{signedWeight(driver.weight)}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Approach card — one for the brute force, one for the optimal solution. */
function Approach({
  eyebrow,
  title,
  body,
  time,
  space,
  steps,
}: {
  eyebrow: string;
  title: string;
  body: string;
  time: string;
  space: string;
  steps?: readonly string[];
}) {
  return (
    <article className="editorial-panel__approach">
      <header>
        <span className="editorial-panel__eyebrow">{eyebrow}</span>
        <h4>{title}</h4>
      </header>
      <p>{body}</p>
      {steps && steps.length > 0 && (
        <ol className="editorial-panel__steps">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      <footer>
        <Chip mono>Time {time}</Chip>
        <Chip mono>Space {space}</Chip>
      </footer>
    </article>
  );
}

/**
 * Editorial: the reasoning between the statement and the solution — intuition,
 * the brute force and what it costs, the insight that removes that cost, the
 * optimal approach, and the traps.
 *
 * Editorials are authored per problem and most problems do not have one yet, so
 * the empty state is a real state rather than an error. The difficulty strip
 * renders either way — it is computed, not written.
 */
export function EditorialPanelBody() {
  const { item } = useCanvasStatic();
  // Keys are catalog item ids, but an API-served catalog can carry a different
  // id for the same plugin, so fall back the way the similar/calibration
  // lookups do rather than silently losing the editorial.
  const editorial = editorialFor(item.id) ?? (item.pluginId ? editorialFor(item.pluginId) : null);

  if (!editorial) {
    return (
      <div className="reference-panel reference-panel--editorial editorial-panel nowheel nodrag flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
        <DifficultyCalibration item={item} />
        <EmptyState
          icon={<BookOpenIcon className="h-5 w-5" />}
          title="No editorial yet"
          hint="This problem has no written walkthrough. The Pattern and Hints tabs still apply."
        />
      </div>
    );
  }

  return (
    <div className="reference-panel reference-panel--editorial editorial-panel ws-scroll nowheel nodrag flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
      <DifficultyCalibration item={item} />

      <section className="editorial-panel__section">
        <h3>Intuition</h3>
        <p>{editorial.intuition}</p>
      </section>

      <Approach
        eyebrow="Start here"
        title={editorial.bruteForce.title}
        body={editorial.bruteForce.body}
        time={editorial.bruteForce.time}
        space={editorial.bruteForce.space}
      />

      <section className="editorial-panel__section editorial-panel__section--insight">
        <h3>The key insight</h3>
        <p>{editorial.insight}</p>
      </section>

      <Approach
        eyebrow="Optimal"
        title={editorial.optimal.title}
        body={editorial.optimal.body}
        time={editorial.optimal.time}
        space={editorial.optimal.space}
        {...(editorial.optimal.steps ? { steps: editorial.optimal.steps } : {})}
      />

      <section className="editorial-panel__section editorial-panel__section--pitfalls">
        <h3>
          <TriangleAlertIcon className="h-3.5 w-3.5" aria-hidden />
          Pitfalls
        </h3>
        <ul>
          {editorial.pitfalls.map((pitfall) => (
            <li key={pitfall}>{pitfall}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
