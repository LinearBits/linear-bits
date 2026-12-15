// Ranking for the Tech Encyclopedia index. A reference tool lives or dies on
// whether typing "k8s" or "pg" puts the right entry first, so name/alias hits
// outrank prose hits instead of relying on catalog order.

import type { TechSkillDef } from '@/content/techSkills.data';

/** Higher is better; a negative score means "no match". */
export function scoreSkill(skill: TechSkillDef, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;

  const name = skill.name.toLowerCase();
  const id = skill.id.toLowerCase();
  const aliases = (skill.aliases ?? []).map((a) => a.toLowerCase());

  if (name === q || id === q || aliases.includes(q)) return 100;
  if (name.startsWith(q)) return 80;
  if (aliases.some((a) => a.startsWith(q))) return 70;
  if (id.startsWith(q)) return 65;
  if (name.includes(q)) return 50;
  if (aliases.some((a) => a.includes(q))) return 40;
  if (id.includes(q)) return 35;
  if (skill.summary.toLowerCase().includes(q)) return 20;
  return -1;
}

/** Filter by kind + query, ordered by relevance (catalog order when idle). */
export function searchSkills(
  skills: readonly TechSkillDef[],
  query: string,
  kind: string,
): TechSkillDef[] {
  const q = query.trim().toLowerCase();
  const byKind = skills.filter((s) => kind === 'all' || s.kind === kind);
  if (!q) return byKind;

  return byKind
    .map((skill, index) => ({ skill, index, score: scoreSkill(skill, q) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.skill);
}

/** Start/end offsets of the first case-insensitive hit, or null. */
export function matchRange(text: string, query: string): [number, number] | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const start = text.toLowerCase().indexOf(q);
  return start === -1 ? null : [start, start + q.length];
}
