import { useState } from 'react';
import { DownloadIcon, ShareIcon } from 'lucide-react';
import { Notice } from '@linearbits/design/components';
import { Button } from '@linearbits/shared/ui/formControls';
import { dismissInstallPrompt, type PwaInstallState } from './usePwaInstall';

interface Props {
  state: PwaInstallState;
  onDismiss: () => void;
}

function IosBanner({ onDismiss }: { onDismiss: () => void }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="px-[var(--hpad)] py-[var(--gap)]" aria-label="Install LinearBits">
      <Notice
        badge="Install"
        title="Install LinearBits"
        description="Practice from your home screen."
        onDismiss={onDismiss}
        media={
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <DownloadIcon className="h-4 w-4" />
          </div>
        }
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="w-min border border-border bg-card hover:bg-muted"
          >
            {expanded ? 'Hide' : 'How?'}
          </Button>
        }
      >
        {expanded ? (
          <ol className="w-full space-y-1.5 rounded-lg border border-border bg-card/80 p-3 text-xs leading-snug text-muted-foreground">
            <li className="flex items-center gap-1.5">
              <span className="font-semibold text-ink">1.</span>
              Tap the
              <ShareIcon className="inline h-3 w-3 text-primary" />
              {/* Every iOS browser can install to the Home Screen, and each has
                  its own Share control — naming Safari sent Chrome and Firefox
                  users looking for a browser they were not using. */}
              <span className="font-semibold text-ink">Share</span> button in your browser.
            </li>
            <li>
              <span className="font-semibold text-ink">2.</span> Scroll down and tap{' '}
              <span className="font-semibold text-ink">&quot;Add to Home Screen&quot;</span>.
            </li>
            <li>
              <span className="font-semibold text-ink">3.</span> Tap{' '}
              <span className="font-semibold text-ink">&quot;Add&quot;</span> — done!
            </li>
          </ol>
        ) : null}
      </Notice>
    </div>
  );
}

function AndroidBanner({ onInstall, onDismiss }: { onInstall: () => void; onDismiss: () => void }) {
  return (
    <div className="px-[var(--hpad)] py-[var(--gap)]" aria-label="Install LinearBits">
      <Notice
        badge="Install"
        title="Install LinearBits"
        description="Faster swipe drills from your launcher."
        onDismiss={onDismiss}
        media={
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <DownloadIcon className="h-4 w-4" />
          </div>
        }
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={onInstall}
            className="w-min border border-border bg-card hover:bg-muted"
          >
            Install
          </Button>
        }
      />
    </div>
  );
}

/**
 * Install prompt rendered just below the MobileApp header.
 * Hidden when `state.kind === 'hidden'` (standalone, already dismissed, or unsupported browser).
 */
export function InstallAppBanner({ state, onDismiss }: Props) {
  if (state.kind === 'hidden') return null;

  const handleDismiss = () => {
    dismissInstallPrompt();
    onDismiss();
  };

  if (state.kind === 'ios') return <IosBanner onDismiss={handleDismiss} />;

  return (
    <AndroidBanner
      onInstall={() => {
        state.prompt();
        onDismiss();
      }}
      onDismiss={handleDismiss}
    />
  );
}
