/**
 * ta-shape-map — a schematic control-flow "shape" of the solution, derived purely
 * from the section kinds (guard / loop / branch / return …). Each section is a
 * node wired top-to-bottom, tinted by kind via the shared --sec-accent map, with
 * the node the caret is in lit up. It turns "a guarded loop with an early return"
 * into a picture that animates in sync with typing. Lives in the Concepts popover
 * so it never crowds the code surface.
 */
import { cn } from '@/lib/utils/cn';
import type { CodeSection } from '@linearbits/typealong/typeAlongSections';
import { SECTION_META } from './typeAlongView';

export function TypeAlongShapeMap({
  sections,
  activeIndex,
}: {
  sections: CodeSection[];
  activeIndex: number;
}) {
  if (sections.length < 2) return null;
  return (
    <div className="tal-shape" role="img" aria-label="Control-flow shape of the solution">
      {sections.map((sec, i) => {
        const Icon = SECTION_META[sec.kind].icon;
        const active = i === activeIndex;
        return (
          <div
            key={i}
            data-kind={sec.kind}
            className={cn('tal-shape__node', active && 'tal-shape__node--active')}
          >
            <span className="tal-shape__glyph">
              <Icon className="h-3.5 w-3.5" aria-hidden />
            </span>
            <span className="tal-shape__label">{sec.title}</span>
            <span className="tal-shape__kind">{SECTION_META[sec.kind].word}</span>
          </div>
        );
      })}
    </div>
  );
}
