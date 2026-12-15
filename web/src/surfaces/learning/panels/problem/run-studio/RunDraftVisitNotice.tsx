import { cn } from '@/lib/utils/cn';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';

/**
 * Said once above the editor when drafts are not reaching the account. A guest
 * or Free account keeps the code buffer and custom input in this browser
 * (`useRunStudioDraft`), so the learner hears where a solution is kept before
 * expecting it on another device. Renders nothing for Pro, whose drafts sync,
 * and nothing while the plan is still being resolved.
 */
export function RunDraftVisitNotice({ className }: { className?: string }) {
  return (
    <SaveToAccountHint
      source="run-studio-draft"
      what="code and custom input"
      className={cn(
        'tal-run__visit-notice flex shrink-0 border-b border-edge px-3 py-1.5',
        className,
      )}
    />
  );
}
