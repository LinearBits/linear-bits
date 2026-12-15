import { pagePath } from '@/lib/navigation/appRoute';

/** Deep-link into the collaborative board with this problem added as a card. */
export function problemCanvasUrl(problemId: string): string {
  const origin = typeof location === 'undefined' ? '' : location.origin;
  return `${origin}${pagePath('interview')}?item=${encodeURIComponent(problemId)}`;
}

/** The problem's own study canvas (one per learner, built in). */
export function problemStudyCanvasPath(problemId: string): string {
  return `${pagePath('interview')}?view=ideas&canvas=${encodeURIComponent(problemId)}`;
}

/** The `?canvas=` problem id of a study-canvas URL (null on any other board URL). */
export function readStudyCanvasId(search: string): string | null {
  const id = new URLSearchParams(search).get('canvas')?.trim() ?? '';
  return /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(id) ? id : null;
}
