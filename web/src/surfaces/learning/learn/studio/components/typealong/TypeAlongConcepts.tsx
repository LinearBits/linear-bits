/**
 * ta-concepts region — the solution-level brief: algorithm pattern, complexity
 * (time / space / difficulty), and concept-glyph cards. A standalone canvas
 * node that reads one session by id.
 */
import { WorkflowIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import {
  useTypeAlongPrefs,
  useTypeAlongSession,
  type TaSession,
} from '@/store/typealong/typeAlongSession';
import type { TypeAlongPrefs } from '@/store/typealong/typeAlongStats';
import { ConceptGlyphIcon, useTypeAlongDerived } from './typeAlongView';
import { TypeAlongShapeMap } from './TypeAlongShapeMap';

export function TypeAlongConcepts({ sessionId }: { sessionId: string }) {
  const session = useTypeAlongSession(sessionId);
  const prefs = useTypeAlongPrefs();
  if (!session) return null;
  return <ConceptsInner session={session} prefs={prefs} />;
}

function ConceptsInner({ session, prefs }: { session: TaSession; prefs: TypeAlongPrefs }) {
  const { brief, sections, activeSectionIndex } = useTypeAlongDerived(session, prefs);
  const difficulty = session.inputs.difficulty;

  return (
    <div className="tal-rail__scroll tal-concept">
      {prefs.shapeMap && <TypeAlongShapeMap sections={sections} activeIndex={activeSectionIndex} />}
      {brief.pattern && (
        <div className="tal-concept__pattern">
          <div className="tal-concept__pattern-name">
            <WorkflowIcon className="h-4 w-4 text-accent" />
            {brief.pattern}
          </div>
          {brief.summary && <p className="tal-concept__pattern-sum">{brief.summary}</p>}
        </div>
      )}
      {(brief.complexity.time || brief.complexity.space || difficulty) && (
        <div className="tal-concept__cx">
          {brief.complexity.time && (
            <span className="tal-concept__cx-item">
              <span className="tal-concept__cx-label">Time</span>
              <code className="tal-xp-code">{brief.complexity.time}</code>
            </span>
          )}
          {brief.complexity.space && (
            <span className="tal-concept__cx-item">
              <span className="tal-concept__cx-label">Space</span>
              <code className="tal-xp-code">{brief.complexity.space}</code>
            </span>
          )}
          {difficulty && (
            <span
              className={cn(
                'tal-concept__diff',
                `tal-concept__diff--${difficulty.trim().toLowerCase()}`,
              )}
            >
              {difficulty}
            </span>
          )}
        </div>
      )}
      <div className="tal-concept__grid">
        {brief.concepts.length === 0 ? (
          <div className={cn(chromeText.tight, 'text-ink3')}>
            No concepts detected for this solution.
          </div>
        ) : (
          brief.concepts.map((c) => (
            <div key={c.id} className="tal-concept__card">
              <ConceptGlyphIcon glyph={c.glyph} className="tal-concept__glyph" />
              <div className="tal-concept__card-body">
                <div className="tal-concept__card-name">{c.name}</div>
                <div className="tal-concept__card-blurb">{c.blurb}</div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
