import type { Ref } from 'react';
import { ScanEyeIcon, XIcon } from 'lucide-react';
import type { CodePiece } from './code/index';
import { cn } from '@linearbits/design/ui/cn';
import { CodePieceOverview } from './CodePieceOverview';

export interface CodeBlueprintPanelProps {
  pieces: CodePiece[];
  lang: string;
  wrap?: boolean;
  /** Compact in-card panel for mobile deck (not full viewport). */
  inline?: boolean;
  onClose: () => void;
  closeRef?: Ref<HTMLButtonElement>;
}

export function CodeBlueprintPanel({
  pieces,
  lang,
  wrap = false,
  inline = false,
  onClose,
  closeRef,
}: CodeBlueprintPanelProps) {
  return (
    <div
      className={cn(
        'code-blueprint-panel code-studio-reassemble nodrag',
        inline && 'code-blueprint-panel--inline',
      )}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      role="region"
      aria-label="Solution blueprint"
      data-inline={inline ? 'true' : 'false'}
    >
      <header className="code-blueprint-header">
        <div className="code-blueprint-title-wrap">
          <ScanEyeIcon className="code-blueprint-title-icon" aria-hidden />
          <div className="min-w-0">
            <h2 className="code-blueprint-title">Solution blueprint</h2>
            <p className="code-blueprint-subtitle">
              {pieces.length} block{pieces.length === 1 ? '' : 's'} · source order
            </p>
          </div>
        </div>
        <button
          tabIndex={0}
          ref={closeRef}
          type="button"
          className="code-blueprint-close"
          aria-label="Close blueprint"
          onClick={onClose}
        >
          <XIcon className="h-4 w-4" />
        </button>
      </header>
      <div className="code-blueprint-body">
        <CodePieceOverview pieces={pieces} lang={lang} wrap={wrap} />
      </div>
    </div>
  );
}
