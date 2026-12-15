import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex-swap.min.css';

/** Loaded on demand: only lessons that contain math pull KaTeX and its fonts. */
export default function KatexMath({ tex, display }: { tex: string; display: boolean }) {
  // trust:false keeps \href, \url and \htmlClass out, so the markup KaTeX returns
  // is its own spans and MathML, never author-controlled HTML.
  const html = useMemo(
    () =>
      katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        trust: false,
        strict: 'ignore',
        maxExpand: 1000,
        maxSize: 20,
      }),
    [tex, display],
  );
  return <span className="lesson-math" dangerouslySetInnerHTML={{ __html: html }} />;
}
