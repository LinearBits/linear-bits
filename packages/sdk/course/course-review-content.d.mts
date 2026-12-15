export type RenderMath = (tex: string, displayMode: boolean) => string;

export interface CourseReviewContentOptions {
  math?: RenderMath;
  links: (ids: readonly string[]) => string;
}

export function escapeHtml(value: unknown): string;
export function inline(text: unknown, renderMath?: RenderMath): string;
export function choiceOrder(length: number, key: unknown): number[];
export function lessonContent(
  lesson: Record<string, unknown>,
  options: CourseReviewContentOptions & {
    studioHref: string | URL;
    renderBlock?: (block: Record<string, unknown>) => string | undefined;
  },
): string;
export function practiceContent(
  problem: Record<string, unknown>,
  practice: Record<string, unknown> | undefined,
  study: Record<string, unknown> | undefined,
  reference: { cases: readonly Record<string, unknown>[] } | undefined,
  options: CourseReviewContentOptions,
): string;
export function checkpointContent(checkpoint: Record<string, unknown>, math?: RenderMath): string;
