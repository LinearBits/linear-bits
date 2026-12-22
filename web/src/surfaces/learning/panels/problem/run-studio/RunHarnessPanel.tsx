import { HighlightedCode } from '@/components/code/HighlightedCode';

/** The generated program around the learner's code, for when a run surprises them. */
export function RunHarnessPanel({
  prepared,
  lang,
}: {
  prepared:
    { ok: true; program: { entrypoint: string; harness: string } } | { ok: false; error: string };
  lang: string;
}) {
  return (
    <section className="tal-run__harness" aria-label="Generated harness">
      <div className="tal-run__harness-head">
        <span>Hidden runner · {prepared.ok ? prepared.program.entrypoint : 'Unavailable'}</span>
        <span>Generated from the selected testcase</span>
      </div>
      {prepared.ok ? (
        <HighlightedCode
          code={prepared.program.harness}
          lang={lang}
          gutter
          className="ws-scroll max-h-[190px] overflow-auto p-2 font-mono"
        />
      ) : (
        <p className="p-3 text-xs text-warn">{prepared.error}</p>
      )}
    </section>
  );
}
