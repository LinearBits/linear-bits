import { Volume2, VolumeX } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { setDojoMuted, useDojoMuted } from '@/store/dojo/dojoAudio';

/** Sound on/off for every dojo, shared by the levels rail and the arena. */
export function MuteButton() {
  const muted = useDojoMuted();
  return (
    <Tooltip label={muted ? 'Unmute sounds' : 'Mute sounds'}>
      <button
        type="button"
        aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
        onClick={(event) => {
          // A mouse click would leave the next Enter or Space on this button.
          if (event.detail > 0) event.currentTarget.blur();
          setDojoMuted(!muted);
        }}
        className="dojo-chrome-bar__btn"
      >
        {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>
    </Tooltip>
  );
}
