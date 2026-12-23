import { useEffect, useRef, useState } from 'react';
import { CheckIcon, CopyIcon, LightbulbIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { copyText } from '@/platform/clipboard';
import { playDojoClick } from '@/store/dojo/dojoAudio';

export interface DojoInterviewTakeawayData {
  patternTitle: string;
  concept: string;
  invariant: string;
  timeComplexity: string;
  spaceComplexity: string;
  interviewScript: string;
  pitfall?: string;
}

export function DojoInterviewTakeaway({
  data,
  className,
}: {
  data: DojoInterviewTakeawayData;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  const handleCopy = () => {
    playDojoClick();
    void copyText(
      `[Interview Takeaway: ${data.patternTitle}]\n` +
        `• Core Invariant: ${data.invariant}\n` +
        `• Complexity: Time ${data.timeComplexity} | Space ${data.spaceComplexity}\n` +
        `• Interview Script: "${data.interviewScript}"` +
        (data.pitfall ? `\n• Classic Pitfall: ${data.pitfall}` : ''),
    ).then((ok) => {
      if (!ok) return;
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2200);
    });
  };

  return (
    <div
      className={cn(
        'dojo-interview-takeaway mt-3 w-full border-t border-edge pt-3 text-left',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            playDojoClick();
            setExpanded((v) => !v);
          }}
          className="flex items-center gap-2 text-left"
        >
          <span className="text-accent">
            <LightbulbIcon className="h-3.5 w-3.5" aria-hidden />
          </span>
          <div>
            <p className="text-2xs text-ink3">Interview takeaway</p>
            <p className="text-xs font-semibold text-ink">{data.patternTitle}</p>
          </div>
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={handleCopy}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-edge bg-panel2 px-2.5 text-2xs font-semibold text-ink2 transition hover:bg-panel hover:text-ink"
          title="Copy script for interview"
        >
          {copied ? (
            <>
              <CheckIcon className="h-3 w-3 text-good" />
              <span className="text-good font-bold">Copied</span>
            </>
          ) : (
            <>
              <CopyIcon className="h-3 w-3 text-ink3" />
              <span>Copy script</span>
            </>
          )}
        </button>
      </div>

      <div className="mt-2 flex flex-col gap-2 text-xs">
        <div>
          <span className="font-semibold text-ink">Invariant: </span>
          <span className="text-ink2">{data.invariant}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 tabular-nums">
          <span className="rounded bg-panel2 px-1.5 py-0.5 text-2xs font-mono font-medium text-ink2">
            Time: {data.timeComplexity}
          </span>
          <span className="rounded bg-panel2 px-1.5 py-0.5 text-2xs font-mono font-medium text-ink2">
            Space: {data.spaceComplexity}
          </span>
        </div>

        {expanded ? (
          <>
            <div className="border-l-2 border-edge pl-2.5 text-ink">
              <div className="mb-1 text-[length:var(--fs-2xs)] text-ink3">
                Say it in the interview
              </div>
              <p className="text-[length:var(--fs-2xs)] leading-relaxed text-ink2">
                "{data.interviewScript}"
              </p>
            </div>

            {data.pitfall ? (
              <div className="text-[length:var(--fs-2xs)] text-ink3">
                <span className="font-semibold text-warn">Common trap: </span>
                {data.pitfall}
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      <button
        tabIndex={0}
        type="button"
        onClick={() => {
          playDojoClick();
          setExpanded((v) => !v);
        }}
        className="mt-1 text-[length:var(--fs-2xs)] font-medium text-accent hover:underline"
      >
        {expanded ? 'Show less' : 'Show full takeaway'}
      </button>
    </div>
  );
}
