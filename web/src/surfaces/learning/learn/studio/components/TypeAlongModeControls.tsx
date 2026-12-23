import {
  EyeIcon,
  EyeOffIcon,
  LightbulbIcon,
  LockIcon,
  MoonIcon,
  RotateCcwIcon,
  ScanEyeIcon,
  Volume2Icon,
  VolumeXIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type { TypeAlongPrefs } from '@/store/typealong/typeAlongStats';
import { soundEnabled } from './typealong/taFeatures';

/** Blind / Peek / Sound / Explain / Zen / Restart — shared by compact bar and full rail. */
export function TypeAlongModeControls({
  prefs,
  peek,
  onPrefs,
  onPeek,
  onRestart,
  variant,
  codeInsightsAllowed = true,
  codeInsightsPlanName = 'Pro',
  onRequestCodeInsights,
}: {
  prefs: TypeAlongPrefs;
  peek: boolean;
  onPrefs: (patch: Partial<TypeAlongPrefs>) => void;
  onPeek: (next: boolean) => void;
  onRestart: () => void;
  variant: 'bar' | 'rail';
  codeInsightsAllowed?: boolean;
  /** The plan that opens code insights, as the catalog names it. */
  codeInsightsPlanName?: string;
  onRequestCodeInsights?: () => void;
}) {
  const rail = variant === 'rail';
  const btn = (active: boolean) =>
    rail ? 'tal-rail__mode' : cn('rounded px-1 py-0.5 hover:text-ink', active && 'text-accent');

  return (
    <>
      <Tooltip label="Blind mode — hide the upcoming code">
        <button
          tabIndex={0}
          type="button"
          aria-pressed={prefs.blind}
          onClick={() => onPrefs({ blind: !prefs.blind })}
          className={btn(prefs.blind)}
          aria-label="Blind mode — hide the upcoming code"
        >
          {prefs.blind ? (
            <EyeOffIcon className="h-3.5 w-3.5" />
          ) : (
            <EyeIcon className="h-3.5 w-3.5" />
          )}
          {rail ? 'Blind' : null}
        </button>
      </Tooltip>
      {prefs.blind && (
        <Tooltip label="Peek — briefly reveal the code">
          <button
            tabIndex={0}
            type="button"
            aria-pressed={peek}
            onClick={() => onPeek(!peek)}
            className={
              rail
                ? 'tal-rail__mode'
                : cn(
                    chromeText.tight,
                    'rounded px-1.5 py-0.5 hover:text-ink',
                    peek && 'text-accent',
                  )
            }
            aria-label="Peek — briefly reveal the code"
          >
            {rail ? <ScanEyeIcon className="h-3.5 w-3.5" /> : null}
            Peek
          </button>
        </Tooltip>
      )}
      <Tooltip label={soundEnabled(prefs) ? 'Sound cues: on' : 'Sound cues: off'}>
        <button
          tabIndex={0}
          type="button"
          aria-pressed={soundEnabled(prefs)}
          onClick={() =>
            onPrefs({ cueMode: 'sound', soundPack: soundEnabled(prefs) ? 'off' : 'mech' })
          }
          className={btn(soundEnabled(prefs))}
          aria-label={soundEnabled(prefs) ? 'Sound cues: on' : 'Sound cues: off'}
        >
          {soundEnabled(prefs) ? (
            <Volume2Icon className="h-3.5 w-3.5" />
          ) : (
            <VolumeXIcon className="h-3.5 w-3.5" />
          )}
          {rail ? 'Sound' : null}
        </button>
      </Tooltip>
      <Tooltip
        label={
          !codeInsightsAllowed
            ? `Code explanations are a ${codeInsightsPlanName} feature`
            : prefs.explain
              ? 'Explanations: on'
              : 'Explanations: off'
        }
      >
        <button
          tabIndex={0}
          type="button"
          aria-pressed={codeInsightsAllowed && prefs.explain}
          onClick={() => {
            if (!codeInsightsAllowed) onRequestCodeInsights?.();
            else onPrefs({ explain: !prefs.explain });
          }}
          className={btn(codeInsightsAllowed && prefs.explain)}
          aria-label={
            !codeInsightsAllowed
              ? `Explain code with ${codeInsightsPlanName}`
              : prefs.explain
                ? 'Explanations: on'
                : 'Explanations: off'
          }
        >
          <LightbulbIcon className="h-3.5 w-3.5" />
          {rail ? 'Explain' : null}
          {!codeInsightsAllowed ? <LockIcon className="h-3 w-3" aria-hidden="true" /> : null}
        </button>
      </Tooltip>
      <Tooltip label="Zen focus mode (Esc to exit)">
        <button
          tabIndex={0}
          type="button"
          aria-pressed={prefs.zen}
          onClick={() => onPrefs({ zen: !prefs.zen })}
          className={btn(prefs.zen)}
          aria-label="Zen focus mode (Esc to exit)"
        >
          <MoonIcon className="h-3.5 w-3.5" />
          {rail ? 'Zen' : null}
        </button>
      </Tooltip>
      <Tooltip label="Restart">
        <button
          tabIndex={0}
          type="button"
          onClick={onRestart}
          aria-label="Restart"
          className={
            rail
              ? 'tal-rail__mode'
              : 'inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:text-ink'
          }
        >
          <RotateCcwIcon className={rail ? 'h-3.5 w-3.5' : 'h-3 w-3'} />
          {rail ? 'Restart' : null}
        </button>
      </Tooltip>
    </>
  );
}
