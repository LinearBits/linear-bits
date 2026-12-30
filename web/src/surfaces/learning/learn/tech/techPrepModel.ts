import { incidentWithheld, openIncidents } from '@/lib/utils/incidentPlaybooks';
import type { TechSkillCategoryDef, TechSkillDef } from '@/content/techSkills.data';
import type { ScratchLang } from '@/store/persistence/scratchTemplates';
import type { TechPrepMastery } from '@/platform/api/techPrepApi';
export { buildTechStudyPackMarkdown, buildTechStudyPackPrintHtml } from './techStudyPackPrint';

export type TechDomainPresetId =
  'all' | 'full-stack' | 'frontend' | 'backend' | 'data' | 'infra' | 'ai-ml';

export interface TechDomainPreset {
  readonly id: TechDomainPresetId;
  readonly label: string;
  readonly description: string;
  readonly categoryIds: readonly string[] | null;
}

export const TECH_DOMAIN_PRESETS: readonly TechDomainPreset[] = [
  {
    id: 'all',
    label: 'All domains',
    description: 'Every technology, pattern, and operational playbook in the encyclopedia.',
    categoryIds: null,
  },
  {
    id: 'full-stack',
    label: 'Full-Stack Core',
    description:
      'Languages, frontend UI, backend runtimes, APIs, databases, testing, and security.',
    categoryIds: ['language', 'frontend', 'backend', 'api', 'database', 'testing', 'security'],
  },
  {
    id: 'frontend',
    label: 'Frontend & Mobile',
    description: 'Web frameworks, state, CSS, browser performance, and mobile platforms.',
    categoryIds: ['frontend', 'mobile', 'testing'],
  },
  {
    id: 'backend',
    label: 'Backend & APIs',
    description: 'Server runtimes, web frameworks, REST/GraphQL/gRPC, and system languages.',
    categoryIds: ['backend', 'api', 'language', 'security'],
  },
  {
    id: 'data',
    label: 'Databases & Data',
    description: 'Relational, NoSQL, caching, event streaming, and analytics engines.',
    categoryIds: ['database', 'data'],
  },
  {
    id: 'infra',
    label: 'Cloud, Infra & Architecture',
    description: 'Distributed systems, cloud platforms, Kubernetes, SRE, and observability.',
    categoryIds: ['architecture', 'cloud', 'devops', 'observability', 'concept'],
  },
  {
    id: 'ai-ml',
    label: 'AI & ML',
    description: 'LLMs, RAG, vector stores, model serving, and ML frameworks.',
    categoryIds: ['ai-ml'],
  },
];

export type TechSkillTabId = 'guide' | 'theory' | 'practice' | 'reference';

export const TECH_SKILL_TABS: readonly { id: TechSkillTabId; label: string }[] = [
  { id: 'guide', label: 'Learn' },
  { id: 'theory', label: 'Interview' },
  { id: 'practice', label: 'Practice' },
  { id: 'reference', label: 'Reference' },
];

/** Reads `?tab=`, including the names of tabs that were folded into these four. */
export function normalizeTechSkillTab(raw: string | null | undefined): TechSkillTabId {
  switch (raw) {
    case 'theory':
    case 'interview':
      return 'theory';
    case 'practice':
    case 'drill':
      return 'practice';
    case 'reference':
    case 'resume':
    case 'deep':
      return 'reference';
    default:
      return 'guide';
  }
}

export function masteryLabel(mastery: TechPrepMastery | undefined): string {
  switch (mastery) {
    case 'mastered':
      return 'Mastered';
    case 'studying':
      return 'Studying';
    default:
      return 'Not started';
  }
}

export function filterSkillsByDomain(
  skills: readonly TechSkillDef[],
  domainId: TechDomainPresetId,
): TechSkillDef[] {
  const preset = TECH_DOMAIN_PRESETS.find((p) => p.id === domainId);
  if (!preset?.categoryIds) return [...skills];
  const allowed = new Set(preset.categoryIds);
  return skills.filter((s) => s.categoryIds.some((cid) => allowed.has(cid)));
}

export function groupByCategory(
  skills: readonly TechSkillDef[],
  categories: readonly TechSkillCategoryDef[],
): { category: TechSkillCategoryDef | undefined; items: TechSkillDef[] }[] {
  const byCategory = new Map(categories.map(({ id }) => [id, [] as TechSkillDef[]]));
  const other: TechSkillDef[] = [];
  for (const skill of skills) {
    let placed = false;
    for (const id of new Set(skill.categoryIds)) {
      const items = byCategory.get(id);
      if (!items) continue;
      items.push(skill);
      placed = true;
    }
    if (!placed) other.push(skill);
  }
  const groups: { category: TechSkillCategoryDef | undefined; items: TechSkillDef[] }[] = [];
  for (const category of categories) {
    const items = byCategory.get(category.id);
    if (items?.length) groups.push({ category, items });
  }
  if (other.length) groups.push({ category: undefined, items: other });
  return groups;
}

export function applyCategoryOrder<
  T extends { category: TechSkillCategoryDef | undefined; items: TechSkillDef[] },
>(groups: readonly T[], order: readonly string[]): T[] {
  if (!order.length) return [...groups];
  const rank = new Map<string, number>();
  order.forEach((id, idx) => rank.set(id, idx));
  return [...groups].sort((a, b) => {
    const aKey = a.category?.id ?? '__other';
    const bKey = b.category?.id ?? '__other';
    const aRank = rank.get(aKey);
    const bRank = rank.get(bKey);
    if (aRank !== undefined && bRank !== undefined) return aRank - bRank;
    if (aRank !== undefined) return -1;
    if (bRank !== undefined) return 1;
    return 0;
  });
}

export function reorderCategoryIds(
  currentOrder: readonly string[],
  fromId: string,
  toId: string,
): string[] {
  if (fromId === toId) return [...currentOrder];
  const list = [...currentOrder];
  const fromIdx = list.indexOf(fromId);
  const toIdx = list.indexOf(toId);
  if (fromIdx < 0 || toIdx < 0) return list;
  const [moved] = list.splice(fromIdx, 1);
  if (moved !== undefined) list.splice(toIdx, 0, moved);
  return list;
}

/**
 * A reorder made while a domain or filter hides some categories: the visible
 * ones take each other's places, and the hidden ones keep theirs.
 */
export function mergeVisibleOrder(
  fullOrder: readonly string[],
  visibleOrder: readonly string[],
): string[] {
  const visible = new Set(visibleOrder);
  const queue = visibleOrder.filter((id) => fullOrder.includes(id));
  let next = 0;
  const merged = fullOrder.map((id) => (visible.has(id) ? (queue[next++] ?? id) : id));
  return [...merged, ...visibleOrder.filter((id) => !fullOrder.includes(id))];
}

/** Map encyclopedia snippet languages into Quick Scratch's runnable Sandbox languages. */
export function toRunnableScratchLang(rawLang: string | undefined): ScratchLang | null {
  if (!rawLang) return null;
  switch (rawLang.trim().toLowerCase()) {
    case 'ts':
    case 'tsx':
    case 'typescript':
      return 'typescript';
    case 'js':
    case 'jsx':
    case 'mjs':
    case 'javascript':
      return 'javascript';
    case 'py':
    case 'python':
      return 'python';
    case 'go':
    case 'golang':
      return 'go';
    case 'java':
      return 'java';
    default:
      return null;
  }
}

/**
 * Distill long interview guidance into 2–3 crisp 30-second spoken-interview
 * bullet points without altering the canonical Deep Dive explanation.
 */
export function distillConciseBullets(notes: string | undefined): string[] {
  if (!notes) return [];
  const cleaned = notes.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const sentences = cleaned
    .split(/(?<=[.!?])\s+(?=[A-Z0-9`])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12);
  if (sentences.length <= 1) {
    return [cleaned.length > 220 ? `${cleaned.slice(0, 217).trimEnd()}…` : cleaned];
  }
  const picked: string[] = [sentences[0]!];
  if (sentences.length >= 2) picked.push(sentences[1]!);
  if (sentences.length >= 3) picked.push(sentences[sentences.length - 1]!);
  return picked.map((line) => (line.length > 190 ? `${line.slice(0, 187).trimEnd()}…` : line));
}

type TechQuizCategory = 'decision' | 'avoid' | 'term' | 'pitfall' | 'incident';

export interface TechQuizQuestion {
  readonly id: string;
  readonly skillId: string;
  readonly tier: 'starter' | 'pro';
  readonly category: TechQuizCategory;
  readonly prompt: string;
  readonly options: readonly string[];
  readonly correctIndex: number;
  readonly explanation: string;
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Strip raw inline markdown backticks when rendering plain-text quiz/caption copy. */
export function stripInlineTicks(text: string): string {
  return text.replace(/`([^`]+)`/g, '$1');
}

function pickDistractors(
  seed: string,
  correct: string,
  pool: readonly string[],
  count: number,
): string[] {
  const normCorrect = correct.trim().toLowerCase();
  const unique: string[] = [];
  const seen = new Set<string>([normCorrect]);
  for (const item of pool) {
    const trimmed = item.trim();
    if (!trimmed || trimmed.length < 10) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(trimmed);
  }
  if (unique.length <= count) return unique;
  const start = stableHash(seed) % unique.length;
  const out: string[] = [];
  const step = Math.max(1, Math.floor(unique.length / (count + 1)));
  for (let i = 0; out.length < count && i < unique.length * 2; i += 1) {
    const candidate = unique[(start + i * step) % unique.length]!;
    if (!out.includes(candidate)) out.push(candidate);
  }
  return out;
}

function buildShuffledOptions(
  seed: string,
  correct: string,
  distractors: readonly string[],
): { options: string[]; correctIndex: number } | null {
  if (distractors.length < 3) return null;
  const cleanCorrect = stripInlineTicks(correct);
  const items = [
    { text: cleanCorrect, isCorrect: true, rank: stableHash(`${seed}:correct`) },
    ...distractors.slice(0, 3).map((text, idx) => ({
      text: stripInlineTicks(text),
      isCorrect: false,
      rank: stableHash(`${seed}:d:${idx}:${text.slice(0, 24)}`),
    })),
  ].sort((a, b) => a.rank - b.rank);
  const correctIndex = items.findIndex((i) => i.isCorrect);
  return {
    options: items.map((i) => i.text),
    correctIndex: correctIndex < 0 ? 0 : correctIndex,
  };
}

/**
 * Deterministically synthesize 4-option MCQs for any encyclopedia skill using
 * its authored decision boundaries, cheat sheet, pitfalls, and incident runbooks.
 * Every question ships with an immediate built-in explanation.
 */
export function buildSkillQuizQuestions(
  skill: TechSkillDef,
  allSkills: readonly TechSkillDef[],
): TechQuizQuestion[] {
  const others = allSkills.filter((s) => s.id !== skill.id);
  const sameCategoryOthers = others.filter((s) =>
    s.categoryIds.some((cid) => skill.categoryIds.includes(cid)),
  );
  const donorPool = sameCategoryOthers.length >= 4 ? sameCategoryOthers : others;

  const questions: TechQuizQuestion[] = [];

  // 1. Decision boundary (Starter)
  if (skill.whenToUse?.[0]) {
    const correct = skill.whenToUse[0];
    const distractors = pickDistractors(
      `${skill.id}:use`,
      correct,
      [...(skill.whenNot ?? []), ...donorPool.flatMap((d) => d.whenNot ?? [])],
      3,
    );
    const built = buildShuffledOptions(`${skill.id}:use`, correct, distractors);
    if (built) {
      questions.push({
        id: `${skill.id}:q-use`,
        skillId: skill.id,
        tier: 'starter',
        category: 'decision',
        prompt: `When is ${skill.name} the strongest fit in production?`,
        options: built.options,
        correctIndex: built.correctIndex,
        explanation: `${skill.name} shines here: ${correct}${
          skill.whenNot?.[0] ? ` By contrast, avoid it when: ${skill.whenNot[0]}` : ''
        }`,
      });
    }
  }

  // 2. Anti-pattern / When NOT to use (Starter)
  if (skill.whenNot?.[0]) {
    const correct = skill.whenNot[0];
    const distractors = pickDistractors(
      `${skill.id}:avoid`,
      correct,
      [...(skill.whenToUse ?? []), ...donorPool.flatMap((d) => d.whenToUse ?? [])],
      3,
    );
    const built = buildShuffledOptions(`${skill.id}:avoid`, correct, distractors);
    if (built) {
      questions.push({
        id: `${skill.id}:q-avoid`,
        skillId: skill.id,
        tier: 'starter',
        category: 'avoid',
        prompt: `Which scenario is a clear signal to AVOID ${skill.name}?`,
        options: built.options,
        correctIndex: built.correctIndex,
        explanation: `Boundary check for ${skill.name}: ${correct}`,
      });
    }
  }

  // 3. Cheat-sheet terms (First term = Starter, next 2 = Pro)
  const terms = skill.cheatSheet ?? [];
  const otherMeanings = [
    ...terms.map((t) => t.meaning),
    ...donorPool.flatMap((d) => (d.cheatSheet ?? []).map((t) => t.meaning)),
  ];
  terms.slice(0, 3).forEach((entry, idx) => {
    const distractors = pickDistractors(`${skill.id}:term:${idx}`, entry.meaning, otherMeanings, 3);
    const built = buildShuffledOptions(`${skill.id}:term:${idx}`, entry.meaning, distractors);
    if (built) {
      questions.push({
        id: `${skill.id}:q-term-${idx}`,
        skillId: skill.id,
        tier: idx === 0 ? 'starter' : 'pro',
        category: 'term',
        prompt: `In ${skill.name}, what does "${entry.term}" refer to?`,
        options: built.options,
        correctIndex: built.correctIndex,
        explanation: `"${entry.term}" in ${skill.name}: ${entry.meaning}`,
      });
    }
  });

  // 4. Production pitfalls (Pro)
  const pitfalls = (skill.pitfalls ?? []).filter((p) => Boolean(p.detail));
  const pitfallPool = [
    ...pitfalls.map((p) => p.detail!),
    ...donorPool.flatMap((d) => (d.pitfalls ?? []).map((p) => p.detail ?? '')),
  ];
  pitfalls.slice(0, 2).forEach((pitfall, idx) => {
    const distractors = pickDistractors(
      `${skill.id}:pitfall:${idx}`,
      pitfall.detail!,
      pitfallPool,
      3,
    );
    const built = buildShuffledOptions(`${skill.id}:pitfall:${idx}`, pitfall.detail!, distractors);
    if (built) {
      questions.push({
        id: `${skill.id}:q-pitfall-${idx}`,
        skillId: skill.id,
        tier: 'pro',
        category: 'pitfall',
        prompt: `What causes the ${skill.name} pitfall "${pitfall.title}"?`,
        options: built.options,
        correctIndex: built.correctIndex,
        explanation: `${pitfall.title}: ${pitfall.detail}`,
      });
    }
  });

  // 5. Incident mitigation (Pro)
  const incidents = openIncidents(skill);
  const mitigationPool = [
    ...incidents.map((inc) => inc.mitigation),
    ...donorPool.flatMap((d) => openIncidents(d).map((inc) => inc.mitigation)),
  ];
  incidents.slice(0, 1).forEach((inc, idx) => {
    const distractors = pickDistractors(
      `${skill.id}:inc:${idx}`,
      inc.mitigation,
      mitigationPool,
      3,
    );
    const built = buildShuffledOptions(`${skill.id}:inc:${idx}`, inc.mitigation, distractors);
    if (built) {
      questions.push({
        id: `${skill.id}:q-inc-${idx}`,
        skillId: skill.id,
        tier: 'pro',
        category: 'incident',
        prompt: `Production alert on ${skill.name} — "${inc.symptom}". What is the best immediate mitigation?`,
        options: built.options,
        correctIndex: built.correctIndex,
        explanation: `Root cause: ${inc.rootCause} Immediate mitigation: ${inc.mitigation}`,
      });
    }
  });

  return questions;
}

/** Build deterministic root-cause choices for an interactive Incident Triage Drill. */
export function buildIncidentTriageChoices(
  skill: TechSkillDef,
  incidentIdx: number,
  allSkills: readonly TechSkillDef[],
): { options: string[]; correctIndex: number } | null {
  const incident = skill.incidentPlaybooks?.[incidentIdx];
  if (!incident || incidentWithheld(incident)) return null;
  const pool = [
    ...openIncidents(skill).map((i) => i.rootCause),
    ...allSkills
      .filter((s) => s.id !== skill.id)
      .flatMap((s) => openIncidents(s).map((i) => i.rootCause)),
  ];
  const distractors = pickDistractors(
    `${skill.id}:triage:${incidentIdx}`,
    incident.rootCause,
    pool,
    3,
  );
  return buildShuffledOptions(`${skill.id}:triage:${incidentIdx}`, incident.rootCause, distractors);
}
