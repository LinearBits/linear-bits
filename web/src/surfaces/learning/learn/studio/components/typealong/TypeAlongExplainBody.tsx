import { ChevronRightIcon, MessageSquareIcon, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type { LineExplain } from '@linearbits/typealong/typeAlongExplain';
import { EXPLAIN_ICON, withInlineCode } from './typeAlongView';
import type { MemoryRoomNote } from './memoryRoomNotes';
import { inferCodeRole } from './doodleCodeNotes';
import { CODE_ROLE_LABEL, CodeRoleGlyph } from '../../notebook/scribble/spec/CodeRoleGlyph';
import { NoteText } from './TypeAlongMemoryNote';

/** What this solution's own note says about the line: its glyph, words and why. */
function LineNoteExplain({ note }: { note: MemoryRoomNote }) {
  const role = note.role ?? inferCodeRole(note.title);
  return (
    <div
      className="tal-xp__note"
      data-code-role={role}
      data-tone={note.cue === 'doodle' ? note.tone : undefined}
    >
      <CodeRoleGlyph role={role} className="tal-xp__glyph" />
      <div className="min-w-0">
        <div className={cn(chromeText.tight, 'flex items-center gap-1.5')}>
          <span className="font-medium uppercase tracking-wide text-ink">
            {CODE_ROLE_LABEL[role]}
          </span>
          <span className="text-ink2">· {note.title}</span>
        </div>
        {note.detail && (
          <p className="mt-0.5 text-xs leading-snug text-ink">
            <NoteText text={note.detail} />
          </p>
        )}
      </div>
    </div>
  );
}

/** Live line explanation — compact strip under the code or inside the Explain rail tab. */
export function TypeAlongExplainBody({
  activeExplain,
  activeLineIndex,
  lineNote,
}: {
  activeExplain: LineExplain | null;
  activeLineIndex: number;
  /** This problem's own note on the active line, shown above the generic read. */
  lineNote?: MemoryRoomNote | undefined;
}) {
  const ExplainIcon: LucideIcon | null = activeExplain ? EXPLAIN_ICON[activeExplain.kind] : null;

  if (activeExplain && ExplainIcon) {
    return (
      <>
        {lineNote && <LineNoteExplain note={lineNote} />}
        <div className={cn(chromeText.tight, 'tal-xp__head flex items-center gap-1.5')}>
          <ExplainIcon className="tal-xp__icon h-3.5 w-3.5 text-accent" />
          <span className="font-medium uppercase tracking-wide text-ink">
            {activeExplain.title}
          </span>
          <span className="text-ink3">· line {activeLineIndex + 1}</span>
        </div>
        <p className="tal-xp__summary mt-1 text-xs leading-snug text-ink">
          {withInlineCode(activeExplain.summary)}
        </p>
        {activeExplain.anatomy && (
          <div className="tal-xp__anatomy mt-1.5 flex flex-wrap gap-1.5">
            {activeExplain.anatomy.map((a, i) => (
              <span key={i} className="tal-xp__part">
                <span className="tal-xp__part-label">{a.label}</span>
                <code className="tal-xp-code">{a.token}</code>
              </span>
            ))}
          </div>
        )}
        {activeExplain.pointers.length > 0 && (
          <div
            className={cn(
              chromeText.tight,
              'tal-xp__pointers mt-1.5 flex flex-col gap-0.5 text-ink3',
            )}
          >
            {activeExplain.pointers.slice(0, 4).map((p, i) => (
              <span key={i} className="inline-flex items-center gap-1">
                <code className="tal-xp-code">{p.token}</code>
                <ChevronRightIcon className="h-3 w-3 shrink-0 opacity-40" />
                <span>{withInlineCode(p.note)}</span>
              </span>
            ))}
          </div>
        )}
      </>
    );
  }

  if (lineNote) return <LineNoteExplain note={lineNote} />;

  return (
    <div className={cn(chromeText.tight, 'tal-xp__head flex items-center gap-1.5 text-ink3')}>
      <MessageSquareIcon className="h-3.5 w-3.5" />
      <span>Explanation appears as you reach each line of code.</span>
    </div>
  );
}
