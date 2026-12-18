import { highlightLandingCode, type LandingCodeLang } from './landingCodeColor';

export interface HighlightedCodeLineProps {
  readonly code: string;
  readonly lang?: LandingCodeLang;
}

/** Inline syntax-highlighted code spans for landing previews (zero WASM/async flash). */
export function HighlightedCodeLine({ code, lang = 'python' }: HighlightedCodeLineProps) {
  return (
    <>
      {highlightLandingCode(code, lang).map((token, idx) => (
        <span key={idx} className={`lb-code-tok lb-code-tok--${token.kind}`}>
          {token.text}
        </span>
      ))}
    </>
  );
}
