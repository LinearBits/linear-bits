import { CloudIcon, CommandIcon } from 'lucide-react';
import { ShortcutBadge } from '@linearbits/design/ui/ShortcutTooltip';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { editorIndentForLang } from '@/lib/editor/codeFormat';
import { StudioStageAdjacentNav } from '../StudioStageFooterNav';
import { RunDraftVisitNotice } from './RunDraftVisitNotice';
import type { RunConsoleTone } from './RunIoSection';
import { useRunCursor, type RunCursorStore } from './runCursorStore';

function CursorPosition({ store }: { store: RunCursorStore }) {
  const { line, column } = useRunCursor(store);
  return (
    <span className="tal-run__statusbar-item tal-run__statusbar-cursor">
      Ln {line}, Col {column}
    </span>
  );
}

function DraftSaveState() {
  const { savesToAccount, pending } = usePersonalizationAccess();
  if (!savesToAccount || pending) return <RunDraftVisitNotice />;
  return (
    <span className="tal-run__statusbar-item">
      <CloudIcon aria-hidden />
      Autosaves to your account
    </span>
  );
}

/**
 * Status bar along the foot of the Run stage: where the draft is kept, where the
 * caret is, how the editor is set, and the way to the next stage. The verdict
 * joins it only in focus mode, when the console that normally shows it is away.
 */
export function RunStudioFooter({
  cursor,
  lang,
  vimEnabled,
  verdict,
  tone,
  onOpenCommands,
}: {
  /** Null while no code editor is on screen (a puzzle). */
  cursor: RunCursorStore | null;
  lang: string;
  vimEnabled: boolean;
  verdict: string | null;
  tone: RunConsoleTone;
  onOpenCommands: () => void;
}) {
  const indent = editorIndentForLang(lang);
  return (
    <footer className="tal-run__statusbar nodrag nowheel" aria-label="Editor status">
      <div className="tal-run__statusbar-lead">
        <DraftSaveState />
        {verdict ? (
          <span className="tal-run__statusbar-item" data-tone={tone} role="status">
            <span className="tal-run__statusbar-dot" aria-hidden />
            {verdict}
          </span>
        ) : null}
      </div>
      <div className="tal-run__statusbar-trail">
        {cursor ? (
          <>
            <CursorPosition store={cursor} />
            <span className="tal-run__statusbar-item tal-run__statusbar-extra">
              {indent.unit === '\t' ? 'Tabs' : 'Spaces'}: {indent.size}
            </span>
            {vimEnabled ? (
              <span className="tal-run__statusbar-item tal-run__statusbar-extra">Vim</span>
            ) : null}
          </>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          className="tal-run__statusbar-btn"
          onClick={onOpenCommands}
        >
          <CommandIcon aria-hidden />
          <span className="tal-run__statusbar-label">Commands</span>
          <ShortcutBadge keys={['mod', 'shift', 'p']} variant="inline" />
        </button>
        <StudioStageAdjacentNav className="tal-run__statusbar-nav" />
      </div>
    </footer>
  );
}
