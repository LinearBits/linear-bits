/**
 * ta-minimap — a thin vertical map of the whole solution pinned to the code
 * node's right edge. Each semantic section is a block sized to its line span and
 * tinted by kind (via the same data-kind → --sec-accent map the bands use); the
 * active section lights up and a caret dot marks "you are here". Clicking a block
 * scrolls that section into view. Purely spatial — no animation — so it reads as
 * a constant map rather than another moving thing.
 */
import {
  useTypeAlongPrefs,
  useTypeAlongSession,
  type TaSession,
} from '@/store/typealong/typeAlongSession';
import type { TypeAlongPrefs } from '@/store/typealong/typeAlongStats';
import { cn } from '@/lib/utils/cn';
import { SECTION_META, useTypeAlongDerived } from './typeAlongView';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { scrollToSection } from './typeAlongScroll';

export function TypeAlongMinimap({ sessionId }: { sessionId: string }) {
  const session = useTypeAlongSession(sessionId);
  const prefs = useTypeAlongPrefs();
  if (!session || !prefs.minimap) return null;
  return <MinimapInner sessionId={sessionId} session={session} prefs={prefs} />;
}

function MinimapInner({
  sessionId,
  session,
  prefs,
}: {
  sessionId: string;
  session: TaSession;
  prefs: TypeAlongPrefs;
}) {
  const runtime = useAppRuntime();
  const { sections, lines, activeSectionIndex, activeLineIndex } = useTypeAlongDerived(
    session,
    prefs,
  );
  const total = Math.max(1, lines.length);
  // Only meaningful once the solution has real structure.
  if (sections.length <= 1) return null;

  const caretPct = (Math.min(activeLineIndex, total - 1) / total) * 100;

  return (
    <div className="tal-minimap nodrag nowheel" aria-hidden>
      <div className="tal-minimap__track">
        {sections.map((sec, si) => {
          const span = sec.endLine - sec.startLine + 1;
          const active = si === activeSectionIndex && !session.state.done;
          return (
            <button
              key={si}
              type="button"
              tabIndex={-1}
              data-kind={sec.kind}
              className={cn('tal-minimap__block', active && 'tal-minimap__block--active')}
              style={{ flexGrow: span }}
              title={`${sec.title} · ${SECTION_META[sec.kind].word}`}
              onClick={() => scrollToSection(runtime, sessionId, si)}
            />
          );
        })}
        <span className="tal-minimap__caret" style={{ top: `${caretPct}%` }} />
      </div>
    </div>
  );
}
