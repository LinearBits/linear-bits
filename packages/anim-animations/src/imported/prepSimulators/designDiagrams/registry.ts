import diagrams from '@linearbits/course-design/problem-diagrams' with { type: 'json' };
import type { DesignDiagramSpec } from './types';

export const designDiagrams = diagrams as Record<string, DesignDiagramSpec>;

export function getDesignDiagram(id: string): DesignDiagramSpec | undefined {
  return designDiagrams[id];
}
