import { DownloadIcon, MicIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { hostPanel } from '../hostPanel';
import { BOARD_EXPORT_FORMATS, useBoardExport } from '../useBoardExport';
import { fmtRecClock, takeFilename, useRecorderTake } from '../recording/audioRecorder';
import { useStudioSessionData } from '../StudioSessionProvider';

function ExportBody() {
  const { hasBoard, status, doExport } = useBoardExport();
  const take = useRecorderTake();
  const { brief } = useStudioSessionData();

  return (
    <div className="interview-export-node flex h-full min-h-0 flex-col justify-between gap-3">
      <p className={cn('text-muted-foreground', chromeText.xs)}>
        Download the shared board for review or handoff.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {BOARD_EXPORT_FORMATS.map(({ id: fmt, label }) => (
          <button
            tabIndex={!hasBoard ? -1 : 0}
            key={fmt}
            type="button"
            onClick={() => doExport(fmt, { beat: true })}
            disabled={!hasBoard}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-theme border border-edge bg-secondary px-2 py-2 font-semibold text-ink2 hover:text-ink disabled:opacity-40',
              'interview-export-node__button',
              chromeText.xs,
            )}
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>
      {take ? (
        <a
          href={take.url}
          download={takeFilename(brief?.candidate, take.mimeType, take.endedAt)}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-theme border border-edge bg-secondary px-2 py-2 font-semibold text-ink2 hover:text-ink',
            chromeText.xs,
          )}
        >
          <MicIcon className="h-3.5 w-3.5" />
          Audio take · {fmtRecClock(take.durationSec)}
        </a>
      ) : null}
      {status ? (
        <p
          role="status"
          className={cn(
            status.includes('failed') || status.includes('empty')
              ? 'text-bad'
              : 'text-muted-foreground',
            chromeText.xs,
          )}
        >
          {status}
        </p>
      ) : null}
    </div>
  );
}

// Routed through hostPanel for its scroll container — the export buttons were
// clipped out of reach in a short docked cell.
export const InterviewExportPanelBody = hostPanel('Export', ExportBody);
