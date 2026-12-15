import structureDiagrams from '@linearbits/course-data-structures/diagrams' with { type: 'json' };
import mermaids from '@linearbits/course-design/problem-mermaids' with { type: 'json' };
import { dpMermaids } from './dpMermaidRegistry';
import type { DesignMermaidSpec } from './mermaidTypes';

export type { DesignMermaidPage, DesignMermaidSpec } from './mermaidTypes';

/**
 * Per-problem Mermaid design blueprints keyed by design problem id. Pure data —
 * the mermaid renderer lives in the learn app (the `mermaid` package is a
 * learn-app dependency), so this registry stays dependency-free.
 */
export const designMermaids: Record<string, DesignMermaidSpec> = {
  ...mermaids,
  ...structureDiagrams,
};

export function getDesignMermaid(id: string): DesignMermaidSpec | undefined {
  return designMermaids[id] ?? dpMermaids[id];
}

/** True when a Mermaid design blueprint exists for this problem id. */
export function hasDesignMermaid(problemId?: string): boolean {
  return !!(problemId && getDesignMermaid(problemId));
}
