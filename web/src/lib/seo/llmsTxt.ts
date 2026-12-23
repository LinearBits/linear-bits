/**
 * `/llms.txt` and `/llms-full.txt` builders (llmstxt.org).
 *
 * The public problem and Memory language routes include semantic content in
 * their initial HTML, while personalized and interactive surfaces still need
 * JavaScript and API data. llms.txt provides a plain-Markdown map of both kinds
 * of route without requiring a browser runtime.
 *
 * `llms.txt` is the index: the abstract plus one line per public page.
 * `llms-full.txt` is the same plus the public free curriculum, which is the
 * part worth grounding an answer on.
 */
import { HOME_FAQ } from './faq';
import { SEO_ROUTES, type SeoRoute } from './routes';
import {
  LEARNING_ACCESS_CLAIM,
  LEARN_LANDING_PATH,
  PLATFORM_SUMMARY,
  SITE_ABSTRACT,
  SITE_NAME,
  absoluteUrl,
} from './site';
import { countLabel } from '@/lib/utils/plural';

/** A curriculum topic as llms-full.txt needs it — titles and shape, not full lesson bodies. */
export interface LlmsCourse {
  id: string;
  title: string;
  summary?: string;
  topics: readonly { title: string; summary?: string; itemCount: number }[];
  problemCount: number;
}

interface LlmsArticle {
  slug: string;
  title: string;
  category: string;
  series?: string;
  readingMinutes: number;
  dek: string;
  question: string;
  bigIdea: string;
}

export interface LlmsContent {
  courses: readonly LlmsCourse[];
  /** Distinct free problems represented by the public curriculum. */
  problemCount: number;
  /** Tech Encyclopedia entries, grouped by their category label. */
  techSkills?: readonly { name: string; category?: string }[];
  /** Published research articles in Articles Studio. */
  articles?: readonly LlmsArticle[];
}

const SECTION_HEADINGS: Record<SeoRoute['section'], string> = {
  product: 'Product',
  learn: 'Learning surfaces',
  // The llms.txt spec reserves "Optional" for pages a model may skip when it is
  // short on context. Legal pages are exactly that.
  optional: 'Optional',
};

/** Section order. "Optional" must come last — the spec gives it skip semantics. */
const SECTION_ORDER: readonly SeoRoute['section'][] = ['product', 'learn', 'optional'];

function linkLine(origin: string, route: SeoRoute): string {
  const label = route.title.replace(/\s*[·—]\s*LinearBits.*$/, '').trim() || SITE_NAME;
  return `- [${label}](${absoluteUrl(origin, route.path)}): ${route.summary}`;
}

function routeSections(origin: string, allRoutes: readonly SeoRoute[]): string[] {
  return SECTION_ORDER.flatMap((section) => {
    const routes = allRoutes.filter((route) => route.section === section);
    if (!routes.length) return [];
    return [`## ${SECTION_HEADINGS[section]}`, '', ...routes.map((r) => linkLine(origin, r)), ''];
  });
}

function header(): string[] {
  return [
    `# ${SITE_NAME}`,
    '',
    `> ${PLATFORM_SUMMARY}`,
    '',
    `LinearBits Learn, at ${LEARN_LANDING_PATH}: ${SITE_ABSTRACT}`,
    '',
    `${SITE_NAME} is an interactive single-page app. Every learning URL listed below`,
    'serves pre-rendered semantic learning content before JavaScript runs;',
    'personalized practice surfaces hydrate in the browser. This file is the',
    'authoritative plain-text map of the public learning experience.',
    '',
    LEARNING_ACCESS_CLAIM,
    '',
  ];
}

export function buildLlmsTxt(origin: string, routes: readonly SeoRoute[] = SEO_ROUTES): string {
  return [...header(), ...routeSections(origin, routes)].join('\n').replace(/\n{3,}/g, '\n\n');
}

function curriculumSection(content: LlmsContent): string[] {
  if (!content.courses.length) return [];
  const lines = [
    '## Public curriculum',
    '',
    `${countLabel(content.courses.length, 'topic')} and ${countLabel(content.problemCount, 'problem')}.`,
    'Each topic is arranged into focused sections on `/learn/map/<course>`; problems open in',
    'Code Studio, and published Memory Rooms live in `/learn/memory/rooms`. Python solutions are',
    'free with an account, and Easy problems open without one.',
    '',
  ];

  for (const course of content.courses) {
    lines.push(`### ${course.title}`, '');
    if (course.summary) lines.push(course.summary, '');
    lines.push(`Problems: ${course.problemCount}`, '');
    for (const topic of course.topics) {
      const summary = topic.summary ? ` — ${topic.summary}` : '';
      const count = `${topic.itemCount} ${topic.itemCount === 1 ? 'item' : 'items'}`;
      lines.push(`- **${topic.title}** (${count})${summary}`);
    }
    lines.push('');
  }
  return lines;
}

function techSection(content: LlmsContent): string[] {
  const skills = content.techSkills ?? [];
  if (!skills.length) return [];

  const byCategory = new Map<string, string[]>();
  for (const skill of skills) {
    const category = skill.category ?? 'Other';
    const bucket = byCategory.get(category);
    if (bucket) bucket.push(skill.name);
    else byCategory.set(category, [skill.name]);
  }

  return [
    '## Tech Encyclopedia',
    '',
    `${skills.length} reference entries on languages, tools, and systems concepts.`,
    '',
    ...[...byCategory.entries()].map(
      ([category, names]) => `- **${category}**: ${names.join(', ')}`,
    ),
    '',
  ];
}

function articlesSection(origin: string, content: LlmsContent): string[] {
  const articles = content.articles ?? [];
  if (!articles.length) return [];
  const lines = [
    '## Articles Studio',
    '',
    `${articles.length} research-backed articles on memory science, spatial learning, study methods, and neural network history.`,
    '',
  ];
  for (const article of articles) {
    const url = absoluteUrl(origin, `/learn/articles/${article.slug}`);
    lines.push(`### [${article.title}](${url})`);
    lines.push('');
    lines.push(
      `- **Category**: ${article.category}${article.series ? ` (${article.series})` : ''}`,
    );
    lines.push(`- **Reading time**: ${article.readingMinutes} min`);
    lines.push(`- **The question**: ${article.question}`);
    lines.push(`- **Big idea**: ${article.bigIdea}`);
    lines.push(`- **Summary**: ${article.dek}`);
    lines.push('');
  }
  return lines;
}

function methodSection(): string[] {
  return [
    '## The Memory Room Method & Grammar',
    '',
    'LinearBits pairs every data structure and algorithm pattern with an illustrated room in BigO City. The memory grammar defines 5 core components for every problem:',
    '',
    '- **Anchor**: The physical locus and emotional/visual hook where the room begins.',
    '- **Invariant**: The immutable mathematical or structural condition that must hold true at every iteration of the algorithm.',
    '- **Cost**: The time and space complexity pegs represented via the 36-symbol Memory Alphabet.',
    '- **Loci**: Ordered stops inside the room guiding the sequential reconstruction of the code with notes away.',
    '- **Retrieval Cue**: The trigger that maps an unseen interview problem back to its known palace room.',
    '',
  ];
}

function faqSection(): string[] {
  return [
    '## Frequently Asked Questions',
    '',
    ...HOME_FAQ.flatMap((entry) => [`### ${entry.question}`, '', entry.answer, '']),
  ];
}

export function buildLlmsFullTxt(
  origin: string,
  content: LlmsContent,
  routes: readonly SeoRoute[] = SEO_ROUTES,
): string {
  return [
    ...header(),
    ...routeSections(origin, routes),
    ...curriculumSection(content),
    ...articlesSection(origin, content),
    ...methodSection(),
    ...techSection(content),
    ...faqSection(),
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
}
