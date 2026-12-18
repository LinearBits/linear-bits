/**
 * The templates the product uses that never touch a mail server.
 *
 * "Template" in this codebase means more than email. A curated plan, an
 * interview rubric, a console profile, a memory-scene starter — each is a
 * reusable authoring form filled with data, and each is something an operator
 * looking for "what templates does this system have?" expects to find. Leaving
 * them out would make the registry quietly mean "email registry".
 *
 * These are described rather than imported. Importing `consoleTemplates.ts`
 * would drag the interview studio's storage layer into the admin bundle for the
 * sake of a count, and `MEMORY_SCENE_TEMPLATES` lives inside a React component.
 * So the counts and ids here are pinned against the real modules in
 * `inAppTemplates.test.ts` instead: drift fails CI rather than shipping a
 * registry that is a version behind.
 */

export type InAppTemplateGroup = {
  id: string;
  name: string;
  /** What this templates, in one line an operator can act on. */
  description: string;
  /** Who consumes it. */
  audience: 'learner' | 'operator' | 'interviewer';
  /** Where the definitions live, repo-relative to `web/`. */
  sourcePath: string;
  /** Where it is edited, if anywhere — an admin route, or null when code-only. */
  editorPath: string | null;
  /** How it is stored and changed, in a sentence. */
  storage: string;
  /** Number of shipped entries. Pinned to the source in the test. */
  count: number;
  /** The shipped ids, in source order. Pinned to the source in the test. */
  entries: readonly string[];
  /** Anything an operator needs before assuming this list is the whole story. */
  notes: string;
  /**
   * True when the group is a document generator rather than a list of authored
   * definitions: `entries` are then the output kinds it can produce, not ids.
   * The two are verified differently — see `inAppTemplates.test.ts`.
   */
  generator?: boolean;
};

export const IN_APP_TEMPLATE_GROUPS: readonly InAppTemplateGroup[] = [
  {
    id: 'plan-templates',
    name: 'Practice plan templates',
    description:
      'Curated problem sequences a learner can start as their own plan — including the Easy-only Free Practice starter set and company interview tracks. Every problem is free to practice with an account (and Easy problems open without signing in), while plans save in the browser or to the account with Pro.',
    audience: 'learner',
    sourcePath: 'src/surfaces/learning/learn/plans/data/planTemplates.ts',
    editorPath: '/admin/content?section=plans',
    storage:
      'Authored in the database (plan_templates) and edited in Content Studio. The entries listed here are the permanent fallback the app serves whenever the templates API returns empty or fails, so guests, offline sessions, and boot-time renders see exactly this list.',
    count: 26,
    entries: [
      'free-practice',
      'author-beast-plan',
      'linearbits-75',
      'linearbits-150',
      'crack-code-signal',
      'big-tech-interview',
      'hard-interview',
      'graphs-deep-dive',
      'dynamic-programming-bootcamp',
      'backtracking-patterns',
      'binary-search-mastery',
      'two-pointers-sliding-window',
      'trees-heaps-essentials',
      'company-google',
      'company-meta',
      'company-amazon',
      'company-microsoft',
      'company-apple',
      'company-adobe',
      'company-bloomberg',
      'company-uber',
      'company-airbnb',
      'company-linkedin',
      'company-salesforce',
      'company-oracle',
      'company-nvidia',
    ],
    notes:
      'Every step in `free-practice` is a published Easy problem open with or without an account. Company tracks share the big-tech scene. The published database set can differ from this fallback — Content Studio is the authority for what learners actually see.',
  },
  {
    id: 'rubric-templates',
    name: 'Interview rubric templates',
    description: 'Weighted scorecards an interviewer starts from when grading a session.',
    audience: 'interviewer',
    sourcePath: 'src/surfaces/career/interview/console/logic/rubricTemplates.ts',
    editorPath: null,
    storage: 'Compiled into the app. Changing one is a code change and a deploy.',
    count: 5,
    entries: ['balanced', 'coding', 'system-design', 'behavioral', 'full-loop'],
    notes: 'The `balanced` template is the default applied when a session names no rubric.',
  },
  {
    id: 'console-templates',
    name: 'Interview console profiles',
    description:
      'A whole console setup — panel layout, config, duration, and focus areas — saved under one name.',
    audience: 'interviewer',
    sourcePath: 'src/surfaces/career/interview/console/consoleTemplates.ts',
    editorPath: null,
    storage:
      'The built-in seeds are compiled in. Interviewers save their own on top, in browser storage on their own device — those never reach the server and cannot be audited here.',
    count: 4,
    entries: ['balanced', 'frontend-screen', 'system-design', 'behavioral'],
    notes: 'Each built-in seeds its rubric from a rubric template, so the two lists move together.',
  },
  {
    id: 'memory-scene-templates',
    name: 'Memory scene starters',
    description:
      'Pre-arranged visual scenes a learner drops onto the canvas as the starting point for their own memory hook.',
    audience: 'learner',
    sourcePath: 'src/surfaces/learning/panels/problem/MemorySceneCardCreator.tsx',
    editorPath: null,
    storage:
      'Compiled into the app as shape arrangements. The scenes learners produce from them are stored per learner and reviewed in Content Studio.',
    count: 5,
    entries: ['blank', 'hungry-dog', 'rear-loader', 'hero-signal', 'treasure-route'],
    notes: '`blank` is the empty canvas, not a scene — it exists so the picker has a "start over".',
  },
  {
    id: 'certificate-templates',
    name: 'Certificate templates',
    description: 'The diploma a learner earns, and the rules that decide when each one is awarded.',
    audience: 'learner',
    sourcePath: 'src/store/persistence/certifications.ts',
    editorPath: null,
    storage:
      'Requirements are compiled in and versioned (CERTIFICATION_RULES_VERSION); the award itself is a claimed credential rendered as a card in DashboardCertificates, with a public verify link — there is no printable diploma. Changing a requirement is a code change and a deploy.',
    count: 3,
    entries: ['dsa-foundations', 'dsa-practitioner', 'dsa-master'],
    notes:
      'The rules version is stamped onto every award, so raising the bar does not retroactively invalidate a certificate someone already holds.',
  },
  {
    id: 'print-packs',
    name: 'Printable pack templates',
    description:
      'The print documents a learner can generate from a plan — the plan itself, its problem set, or a condensed cheat sheet.',
    audience: 'learner',
    sourcePath: 'src/surfaces/learning/learn/plans/planPrint.ts',
    editorPath: null,
    storage: 'Composed as HTML at print time from the learner\u2019s own plan. Nothing is stored.',
    count: 3,
    entries: ['plan', 'problems', 'cheat-sheet'],
    notes:
      'Rendered into a popup window rather than the app document, so app styling never leaks into the printed page.',
    generator: true,
  },
  {
    id: 'seo-file-templates',
    name: 'Generated site files',
    description:
      'robots.txt, the sitemap, and the llms.txt pair — each generated from the one route table rather than hand-maintained.',
    audience: 'operator',
    sourcePath: 'src/lib/seo',
    editorPath: null,
    storage:
      'Generated from the shared route table by `npm run build-seo-assets`, committed to public/, and re-verified in CI by check-seo-assets — so a new public route appears in all four at once or the build fails. They are not regenerated at deploy time; the committed files are what ships.',
    count: 4,
    entries: ['robots.txt', 'sitemap.xml', 'llms.txt', 'llms-full.txt'],
    notes:
      'robots.txt distinguishes answer-engine crawlers from training crawlers; the policy is in the builder, not in a static file.',
    generator: true,
  },
  {
    id: 'run-starter-stub',
    name: 'Run starter buffer',
    description:
      'The buffer an independent attempt starts from, derived from the reference solution rather than written by hand.',
    audience: 'learner',
    sourcePath: 'src/surfaces/learning/panels/problem/run-studio/starterStub.ts',
    editorPath: null,
    storage:
      'Derived at runtime: the reference solution with its function bodies replaced by a comment, so the signature is exactly the one the runner knows how to call.',
    count: 1,
    entries: ['go'],
    notes:
      'Go only. Every other language keeps a blank buffer, because the skeleton extractor would echo the reference solution back — which is the one thing it must never hand over.',
    generator: true,
  },
];

/** One group by id, or undefined. */
export function findInAppTemplateGroup(id: string): InAppTemplateGroup | undefined {
  return IN_APP_TEMPLATE_GROUPS.find((group) => group.id === id);
}
