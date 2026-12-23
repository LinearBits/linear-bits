import { useMemo, useState } from 'react';
import { CheckIcon, ChevronDownIcon, ChevronRightIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { plural } from '@/lib/utils/plural';
import { LearnWidget } from '../widgets/LearnWidget';
import { resolveMistake, useProgressMistakes } from '@/store/persistence';
import { groupMistakesByProblem } from './mistakeGroups';
import './dashboard-mistakes.css';

/** The band's to-fix chip scrolls here. */
const MISTAKES_ID = 'learn-fix';

/** How many problems the accordion shows; the header still prints the total. */
const MAX_GROUPS = 3;

/** Cross-problem review of wrong Checkpoint answers, grouped by problem. */
export function DashboardMistakesPanel({ onOpenProblem }: { onOpenProblem: (id: string) => void }) {
  const mistakes = useProgressMistakes();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const groups = useMemo(
    () => groupMistakesByProblem(mistakes, showAll ? {} : { limit: MAX_GROUPS }),
    [mistakes, showAll],
  );
  const total = useMemo(
    () => new Set(mistakes.map((mistake) => mistake.problemId)).size,
    [mistakes],
  );

  // Nothing to fix means no widget at all, not an empty cell: the host used to
  // draw an unconditional section wrapper around this and paid a divider plus
  // a row of dead space for every learner with a clean log.
  if (groups.length === 0) return null;

  const hidden = total - groups.length;

  return (
    <LearnWidget
      id="mistakes"
      className="learning-mistakes"
      title="Fix your mistakes"
      stat={`${mistakes.length} to fix`}
      sensitive
      domId={MISTAKES_ID}
      focusable
    >
      {/* A lede, not the empty-state line: `teach` renders after the body, and
          this sentence introduces the list rather than standing in for it. */}
      <p className="lw-lede">
        {mistakes.length} wrong Checkpoint answer{mistakes.length === 1 ? '' : 's'} to revisit.
      </p>
      <div className="learning-mistakes__groups">
        {groups.map((group) => {
          const expanded = expandedId === group.problemId;
          return (
            <div key={group.problemId} className="learning-mistakes__group">
              <div className="learning-mistakes__row">
                <button
                  tabIndex={0}
                  type="button"
                  className="learning-mistakes__toggle"
                  aria-expanded={expanded}
                  onClick={() => setExpandedId(expanded ? null : group.problemId)}
                >
                  {expanded ? <ChevronDownIcon aria-hidden /> : <ChevronRightIcon aria-hidden />}
                  <span>{group.problemTitle}</span>
                  <small className="learning-mistakes__count">{group.mistakes.length}</small>
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="lw-btn"
                  aria-label={`Open ${group.problemTitle}`}
                  onClick={() => onOpenProblem(group.problemId)}
                >
                  Open
                </button>
              </div>
              <CompanyInterviewTags
                problem={group.problemId}
                compact
                maxVisible={2}
                className="mt-1.5"
              />
              {expanded ? (
                <ul className="learning-mistakes__details">
                  {group.mistakes.map((m) => (
                    <li key={m.id} className="learning-mistakes__item">
                      <p className="learning-mistakes__prompt">{m.prompt}</p>
                      <p className="learning-mistakes__answers">
                        <span className="learning-mistakes__picked">You picked: {m.picked}</span>
                        <span className="learning-mistakes__right">Correct: {m.answer}</span>
                      </p>
                      <Tooltip label="Mark resolved on this device">
                        <button
                          tabIndex={0}
                          type="button"
                          className="lw-btn"
                          onClick={() => resolveMistake(m.id)}
                        >
                          <CheckIcon aria-hidden /> Resolved
                        </button>
                      </Tooltip>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </div>
      {hidden > 0 || showAll ? (
        <button
          tabIndex={0}
          type="button"
          className="lw-more cursor-pointer text-left font-medium text-accent hover:underline"
          onClick={() => setShowAll((prev) => !prev)}
        >
          {showAll
            ? 'Show fewer'
            : `Show ${hidden} more ${plural(hidden, 'problem', 'problems')} in your log`}
        </button>
      ) : null}
    </LearnWidget>
  );
}
