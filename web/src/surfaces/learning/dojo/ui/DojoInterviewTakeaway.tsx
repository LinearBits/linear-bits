import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Lightbulb, Sparkles } from 'lucide-react';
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
        'dojo-interview-takeaway mt-3 w-full rounded-xl border border-accent/30 bg-panel/90 p-3.5 text-left shadow-theme-md transition backdrop-blur',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            playDojoClick();
            setExpanded((v) => !v);
          }}
          className="flex items-center gap-2 text-left group"
        >
          <span className="grid h-6 w-6 place-items-center rounded-md bg-accent/20 text-accent group-hover:bg-accent group-hover:text-accent-contrast transition">
            <Lightbulb className="h-3.5 w-3.5" aria-hidden />
          </span>
          <div>
            <p className="text-2xs font-bold uppercase tracking-wider text-accent-ink">
              Interview Master Takeaway
            </p>
            <p className="text-xs font-semibold text-ink">{data.patternTitle}</p>
          </div>
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-edge bg-panel2 px-2.5 text-2xs font-semibold text-ink2 transition hover:bg-panel hover:text-ink"
          title="Copy script for interview"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-good" />
              <span className="text-good font-bold">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3 text-ink3" />
              <span>Copy Script</span>
            </>
          )}
        </button>
      </div>

      <div
        className={cn(
          'mt-2.5 flex flex-col gap-2 border-t border-edge/60 pt-2.5 text-xs',
          !expanded && 'line-clamp-3',
        )}
      >
        <div>
          <span className="font-semibold text-ink">The Invariant: </span>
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

        <div className="rounded-lg border border-accent/20 bg-accent/5 p-2 text-ink">
          <div className="mb-1 flex items-center gap-1 text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-accent">
            <Sparkles className="h-2.5 w-2.5" />
            <span>Verbal Script on Interview Day</span>
          </div>
          <p className="italic text-[length:var(--fs-2xs)] leading-relaxed text-ink2">
            "{data.interviewScript}"
          </p>
        </div>

        {data.pitfall ? (
          <div className="text-[length:var(--fs-2xs)] text-ink3">
            <span className="font-semibold text-warn">Classic Trap: </span>
            {data.pitfall}
          </div>
        ) : null}
      </div>

      <button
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
