export interface ComplexityInfo {
  time?: string;
  space?: string;
}

/** Parse `Time:` / `Space:` from solution header comments (e.g. `// Time: O(V+E) | Space: O(V)`). */
export function parseComplexity(text: string): ComplexityInfo {
  // `O\((?:[^()]+|\([^()]*\))*\)` balances one level of nested parens so `O(n log(n))`
  // is kept whole; the `[^|\n]+` fallback stops at a pipe for both Time and Space.
  const time = text.match(/Time:\s*(O\((?:[^()]+|\([^()]*\))*\)|[^|\n]+)/i)?.[1]?.trim();
  const space = text.match(/Space:\s*(O\((?:[^()]+|\([^()]*\))*\)|[^|\n]+)/i)?.[1]?.trim();
  return {
    ...(time ? { time } : {}),
    ...(space ? { space } : {}),
  };
}
