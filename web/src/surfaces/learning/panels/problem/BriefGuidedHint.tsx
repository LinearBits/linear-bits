import { useBriefGuidedHintSeen, useBriefGuidedMode } from '@/store/user-prefs/briefGuidedPrefs';

/** One-time tip shown the first time Guided mode is enabled. */
export function BriefGuidedHint() {
  const [guided] = useBriefGuidedMode();
  const [hintSeen, dismissHint] = useBriefGuidedHintSeen();

  if (!guided || hintSeen) return null;

  return (
    <div className="problem-brief-guided__hint" role="status">
      <span className="problem-brief-guided__hint-mark" aria-hidden />
      <span className="problem-brief-guided__hint-text">
        Tap to circle what matters · use arrow keys to move between words
      </span>
      <span className="problem-brief-guided__hint-sep" aria-hidden>
        ·
      </span>
      <button
        tabIndex={0}
        type="button"
        className="problem-brief-guided__hint-dismiss nodrag"
        onClick={(e) => {
          e.stopPropagation();
          dismissHint();
        }}
      >
        Got it
      </button>
    </div>
  );
}
