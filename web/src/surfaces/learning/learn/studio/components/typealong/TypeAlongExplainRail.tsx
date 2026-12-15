import type { CodeSection } from '@linearbits/typealong/typeAlongSections';
import type { LineExplain } from '@linearbits/typealong/typeAlongExplain';
import { SECTION_META, withInlineCode } from './typeAlongView';
import { TypeAlongExplainBody } from './TypeAlongExplainBody';
import type { MemoryRoomNote } from './memoryRoomNotes';

/** Explain tab body for the maximized type-along guide rail. */
export function TypeAlongExplainRail({
  activeSection,
  activeSectionIndex,
  sectionCount,
  hidePending,
  activeExplain,
  activeLineIndex,
  lineNote,
}: {
  activeSection: CodeSection | null;
  activeSectionIndex: number;
  sectionCount: number;
  hidePending: boolean;
  activeExplain: LineExplain | null;
  activeLineIndex: number;
  lineNote?: MemoryRoomNote | undefined;
}) {
  return (
    <div className="tal-rail__scroll">
      {activeSection && (
        <div className="tal-sec-card" data-kind={activeSection.kind}>
          <div className="tal-sec-card__head">
            <span className="tal-sec-card__idx">
              {(() => {
                const Icon = SECTION_META[activeSection.kind].icon;
                return <Icon className="h-3.5 w-3.5" />;
              })()}
            </span>
            <span className="tal-sec-card__title">{activeSection.title}</span>
            <span className="tal-sec-card__count">
              {activeSectionIndex + 1}/{sectionCount}
            </span>
          </div>
          {!hidePending && (
            <p className="tal-sec-card__summary">{withInlineCode(activeSection.summary)}</p>
          )}
          {!hidePending && activeSection.steps.length > 0 && (
            <ol className="tal-sec-card__steps">
              {activeSection.steps.map((s, i) => (
                <li key={i}>{withInlineCode(s)}</li>
              ))}
            </ol>
          )}
        </div>
      )}
      <div className="tal-xp">
        <TypeAlongExplainBody
          activeExplain={activeExplain}
          activeLineIndex={activeLineIndex}
          lineNote={lineNote}
        />
      </div>
    </div>
  );
}
