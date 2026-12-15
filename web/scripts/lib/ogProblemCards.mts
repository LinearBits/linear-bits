/**
 * Where a problem statement's social card lives, and what it says about
 * itself. Shared by the card generator (which writes the JPEGs) and the SEO
 * shell generator (which points `og:image` at them), so neither can guess the
 * other's path.
 */
export const OG_PROBLEM_CARD_WIDTH = 1200;
export const OG_PROBLEM_CARD_HEIGHT = 630;

/** Public path of the card, served from `public/`. */
export function ogProblemCardPath(itemId: string): string {
  return `/og/problems/${encodeURIComponent(itemId)}.jpg`;
}

export function ogProblemCardAlt(input: {
  title: string;
  difficulty?: string | undefined;
  pattern?: string | undefined;
}): string {
  const kind = [input.difficulty, input.pattern].filter(Boolean).join(' ');
  return `${input.title} — ${kind ? `${kind} ` : ''}memory room on LinearBits`;
}
