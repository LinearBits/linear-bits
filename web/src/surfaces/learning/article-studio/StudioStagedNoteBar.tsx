import { ZapIcon } from 'lucide-react';
import {
  type StudioArticleSummaryRecord,
  flushStudioArticleStagedNote,
  updateStudioArticleStagedNote,
} from './articleStudioApi';

export function StudioStagedNoteBar({
  record,
  draft,
  onDraftChange,
}: {
  record: StudioArticleSummaryRecord;
  draft: { slug: string; note: string } | null;
  onDraftChange: (draft: { slug: string; note: string } | null) => void;
}) {
  // The catalog hears about a note once typing pauses, so the field shows its own draft meanwhile.
  const handleNoteChange = (note: string) => {
    onDraftChange({ slug: record.slug, note });
    void updateStudioArticleStagedNote(record.slug, note);
  };

  return (
    <details className="yt-staged-note-disclosure" data-testid="article-staged-note-bar">
      <summary>
        <ZapIcon size={11} aria-hidden="true" /> Current story note
        {record.stagedNote ? <span>{record.stagedNote}</span> : null}
      </summary>
      <input
        type="text"
        className="yt-staged-note-input"
        value={draft?.slug === record.slug ? draft.note : (record.stagedNote ?? '')}
        onChange={(e) => handleNoteChange(e.target.value)}
        onBlur={() => {
          void flushStudioArticleStagedNote(record.slug);
          onDraftChange(null);
        }}
        placeholder="What is left on this one? (e.g., check the Stop 3 scene)"
        aria-label="Current story note for this article"
        data-testid="article-staged-note-input"
      />
    </details>
  );
}
