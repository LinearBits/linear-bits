/**
 * Echoes section — the "this block shows up all over" view, rendered inside the
 * guide panel below the block's description.
 *
 * For the block the learner is on (or pinned via a section radar), it looks the
 * block up in the generated echo index and lists every OTHER problem that shares
 * it — grouped by named concept ("Swap two elements — in 31 problems") with a
 * little simulation and a connect-the-problems constellation, then by raw
 * structural shape. Each row links out to that problem's studio in a new tab, so
 * the current typing run is never lost. When the block has no echoes (or the
 * index is still loading) this renders NOTHING — the guide panel collapses to
 * just the block description rather than showing an empty shell.
 *
 * The heavy index is lazy-loaded the first time this section mounts.
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRightIcon, RadarIcon } from 'lucide-react';
import type { EchoGroup, EchoIndex } from '@/lib/echoes';
import { echoGroupsForLanguage } from '@/lib/echoes/language';
import { echoesForText, loadEchoIndex, loadedEchoIndex } from '@/content/echoes';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { useProgrammingLanguage } from '@/store/user-prefs';
import { PROGRAMMING_LANGUAGE_LABELS } from '@/lib/programmingLanguage';
import { useTypeAlongPrefs, useTypeAlongSession } from '@/store/typealong/typeAlongSession';
import { useTypeAlongDerived } from './typeAlongView';
import { prefersReducedMotion } from './typeAlongViewHelpers';
import { useEchoSelection } from '@/store/patterns/echoSession';
import {
  echoDiscoveredCount,
  getEchoConnections,
  isEchoDiscovered,
  recordEchoDiscovery,
  useEchoConnections,
} from '@/store/patterns/echoConnections';
import { setEchoSpotlight } from '@/store/patterns/echoSpotlight';
import { TypeAlongBlockSim } from './TypeAlongBlockSim';
import { TypeAlongEchoConstellation } from './TypeAlongEchoConstellation';
import { problemTypeAlongUrl } from './echoNav';

/**
 * Echo members in other problems. Members carry plugin ids, and a foundation
 * problem's item id differs (three-sum-core vs prep-sorting-3sum), so the
 * current problem is matched by canonical id or it lists itself as an echo.
 */
export function otherProblemMembers<M extends { problemId: string }>(
  members: readonly M[],
  currentId: string | undefined,
): M[] {
  const self = currentId ? canonicalItemId(currentId) : undefined;
  return members.filter((m) => canonicalItemId(m.problemId) !== self);
}

const EMPTY_ECHO_INDEX: EchoIndex = {
  groups: [],
  byKey: {},
  concepts: [],
  stats: { problems: 0, blocks: 0, groups: 0, concepts: 0 },
};

/** Lazy-load the echo index; null until the (chunky) artifact resolves. */
function useEchoIndex(): { index: EchoIndex | null; failed: boolean } {
  const [index, setIndex] = useState<EchoIndex | null>(loadedEchoIndex());
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (index || failed) return;
    let live = true;
    void loadEchoIndex()
      .then((i) => {
        if (!live) return;
        setFailed(false);
        setIndex(i);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [failed, index]);
  return { index, failed };
}

const DIFF_CLASS: Record<string, string> = {
  Easy: 'echo-diff--easy',
  Medium: 'echo-diff--med',
  Hard: 'echo-diff--hard',
};

export const GroupCard = memo(function GroupCard({
  group,
  index,
  currentId,
}: {
  group: EchoGroup;
  index: EchoIndex;
  currentId: string | undefined;
}) {
  const [expanded, setExpanded] = useState(false);
  // "New!" until the learner actually explores this connection (opens a match or
  // expands the list) — recorded on that intentional act, not merely on render.
  const [freshOnMount] = useState(() => !isEchoDiscovered(getEchoConnections(), group.key));
  const concept = group.concept ? index.concepts.find((c) => c.id === group.concept) : undefined;
  const members = otherProblemMembers(group.members, currentId);

  if (members.length === 0) return null;
  const shown = expanded ? members : members.slice(0, 6);
  const explore = () => recordEchoDiscovery(group.key);

  return (
    <div className="echo-group">
      <div className="echo-group__head">
        <RadarIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
        <span className="echo-group__title">{group.label}</span>
        {freshOnMount && <span className="echo-group__new">New!</span>}
        {/* Count the rows actually listed (currentId excluded) so it agrees with the
            list, the "show N more" button, and the section header's reach count. */}
        <span className="echo-group__count">
          in {members.length} problem{members.length === 1 ? '' : 's'}
        </span>
      </div>
      {concept?.blurb && <p className="echo-group__blurb">{concept.blurb}</p>}
      {concept && <TypeAlongBlockSim simKey={concept.simKey} kind={group.kind} />}
      <TypeAlongEchoConstellation label={concept?.label ?? group.label} members={members} />

      <ul className="echo-group__list">
        {shown.map((m) => (
          <li key={`${m.problemId}:${m.sectionIndex}`} className="echo-member">
            <a
              className="echo-member__link"
              href={problemTypeAlongUrl(m.problemId)}
              target="_blank"
              rel="noreferrer"
              aria-label={`Open ${m.title} in a new tab`}
              onClick={explore}
            >
              <span className={`echo-diff ${DIFF_CLASS[m.difficulty] ?? 'echo-diff--med'}`}>
                {m.difficulty.slice(0, 1)}
              </span>
              <span className="echo-member__name">{m.title}</span>
              <ArrowUpRightIcon className="h-3 w-3 opacity-60" aria-hidden />
            </a>
            <pre className="echo-member__snippet">{m.snippet}</pre>
          </li>
        ))}
      </ul>
      {members.length > 6 && (
        <button
          tabIndex={0}
          type="button"
          className="echo-group__more"
          onClick={() => {
            explore();
            setExpanded((e) => !e);
          }}
        >
          {expanded ? 'Show fewer' : `Show ${members.length - 6} more`}
        </button>
      )}
    </div>
  );
});

/**
 * The echoes view for one block. Reads the shared session + echo selection so it
 * targets the same block the guide panel's description does.
 */
export function TypeAlongEchoesSection({ sessionId }: { sessionId: string }) {
  const session = useTypeAlongSession(sessionId);
  const prefs = useTypeAlongPrefs();
  const selection = useEchoSelection(sessionId);
  const { index, failed } = useEchoIndex();

  if (!session) return null;
  if (failed) {
    return (
      <p className="echo-error text-sm text-ink3" role="status">
        Echoes could not load. Try again after a refresh.
      </p>
    );
  }
  return (
    <EchoesInner
      session={session}
      prefs={prefs}
      sectionPick={selection.section}
      selectionTick={selection.tick}
      index={index}
    />
  );
}

function EchoesInner({
  session,
  prefs,
  sectionPick,
  selectionTick,
  index,
}: {
  session: NonNullable<ReturnType<typeof useTypeAlongSession>>;
  prefs: ReturnType<typeof useTypeAlongPrefs>;
  sectionPick: number | null;
  selectionTick: number;
  index: EchoIndex | null;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const { lines, sections, activeSectionIndex } = useTypeAlongDerived(session, prefs);
  const sectionIndex =
    sectionPick != null && sections[sectionPick] ? sectionPick : activeSectionIndex;
  const section = sections[sectionIndex] ?? sections[0];
  const currentId = session.inputs.itemId;

  const sectionText = useMemo(() => {
    if (!section) return '';
    return lines
      .slice(section.startLine, section.endLine + 1)
      .map((l) => l.text)
      .join('\n');
  }, [section, lines]);

  const staticGroups = useMemo(
    () => (index && sectionText ? echoesForText(index, sectionText) : []),
    [index, sectionText],
  );

  const [programmingLanguage] = useProgrammingLanguage();
  const groups = useMemo(
    () => echoGroupsForLanguage(staticGroups, programmingLanguage),
    [staticGroups, programmingLanguage],
  );
  const renderIndex = index ?? EMPTY_ECHO_INDEX;

  // Mirror the block being explored to any standalone block-sim canvas node.
  useEffect(() => {
    const cg = groups.find((g) => g.concept);
    if (!cg || !index) return;
    const c = index.concepts.find((x) => x.id === cg.concept);
    setEchoSpotlight({ simKey: c?.simKey, kind: cg.kind, label: cg.label });
  }, [groups, index]);

  // A section-band radar click retargets this section to a new block; snap the
  // scroll back to the top so the fresh match set starts in view. Keyed on the
  // click tick so it fires per radar click, not when the caret drifts.
  useEffect(() => {
    if (sectionPick == null) return;
    bodyRef.current?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [selectionTick, sectionPick]);

  const connections = useEchoConnections();
  const discovered = echoDiscoveredCount(connections);

  if (staticGroups.length === 0) return null;

  // Echoes DO exist, but none in the selected language. The concept matchers are
  // Go-shaped, so a Java learner sees ~17 groups where Go has ~97 — and the panel used
  // to just disappear, with no hint that switching language would bring it back.
  if (groups.length === 0) {
    return (
      <section className="tal-guide__echoes" aria-label="Echoes">
        <div className="tal-guide__ebody">
          <p className="echo-panel__empty">
            No {PROGRAMMING_LANGUAGE_LABELS[programmingLanguage]} echoes for this block yet —{' '}
            {staticGroups.length} pattern{staticGroups.length === 1 ? '' : 's'} matched in other
            languages. Switch the studio language to explore them.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="tal-guide__echoes" aria-label="Echoes">
      <div className="tal-guide__ebody" ref={bodyRef}>
        <div className="echo-panel__groups">
          {groups.map((g) => (
            <GroupCard key={g.key} group={g} index={renderIndex} currentId={currentId} />
          ))}
        </div>
      </div>

      {discovered > 0 && (
        <div className="echo-panel__foot" aria-label="Echo groups you've opened across problems">
          <RadarIcon className="h-3 w-3 text-accent" aria-hidden />
          <span>
            {discovered} pattern{discovered === 1 ? '' : 's'} connected
          </span>
        </div>
      )}
    </section>
  );
}
