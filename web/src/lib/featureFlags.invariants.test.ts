import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  FEATURE_FLAGS,
  FEATURE_FLAG_KEYS,
  featureFlagAncestors,
  isFeatureFlagEnabled,
  type FeatureFlagKey,
} from './featureFlags';
import { EXPERIMENT_VARIANTS } from './analytics/posthogClient';
import { FLAG_MIRRORS, publishFlagMirrors } from '@/shell/config/flagMirrors';
import { isRunAttestationEnabled } from '@/store/persistence/runAttestationGate';
import { isExperimentsEnabled } from '@/lib/featureFlags/experimentsAccess';
import { isCodeRunnerEnabled } from '@/lib/run/codeRunnerGate';
import { isReferralsEnabled } from '@/shell/auth/referralsGate';
import { isNotebookSkinLesson } from '@/lib/content/notebookSkin';
import { NOTEBOOK_SKIN_LESSON_IDS } from '@/surfaces/learning/learn/studio/notebook/notebookSkinLessonIds';
import { isNotebookProblemSkinItem } from '@/lib/content/notebookProblemSkin';
import { NAV_FLAG_GATES, NAV_ITEM_ROUTE } from '@/shell/chrome/navFlags';
import { ROUTE_FLAG_GATES } from '@/lib/navigation/routeDefs';
import { ROUTES } from '@/shell/routing/routes';
import type { AppRoute } from '@/store/workspace';
import { resolveSiblingSuites } from '../../scripts/lib/siblingSuites.mjs';

/**
 * The invariants that keep one flag from meaning three different things.
 *
 * Every check here exists because its absence shipped a real defect: a nav pill
 * advertising a route it did not gate on, a registry that reported "Effective
 * on" for a page answering "unavailable", a flag whose only consumer had been
 * deleted. Tests are exempt from the layer boundaries, which is what lets this
 * file read the registry, the route table and the nav table together.
 */

const SRC = new URL('..', import.meta.url).pathname;
const FIRST_NOTEBOOK_LESSON_ID = [...NOTEBOOK_SKIN_LESSON_IDS][0]!;
/**
 * The problem skin is on for every problem that renders the overview book, so
 * any non-empty id outside `NOTEBOOK_PROBLEM_SKIN_EXCLUDED_IDS` reads the store.
 * Naming a real catalog id here would couple this guard to content edits.
 */
const ANY_PROBLEM_ID = 'a-problem-that-renders-the-overview-book';

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === '_generated' || entry === 'node_modules' || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)) out.push(full);
  }
  return out;
}

const SUITE_SOURCES = new Map(
  resolveSiblingSuites(join(SRC, '..')).map((suite) => [
    suite.id,
    suite.graphDirs.filter((dir) => existsSync(dir)),
  ]),
);
const HAS_ERP_SRC = (SUITE_SOURCES.get('erp')?.length ?? 0) > 0;
const HAS_JOBS_SRC = (SUITE_SOURCES.get('jobs')?.length ?? 0) > 0;
const CONSUMER_FILES = [
  ...sourceFiles(SRC),
  ...[...SUITE_SOURCES.values()].flat().flatMap((dir) => sourceFiles(dir)),
].filter((file) => !file.endsWith('/lib/featureFlags.ts') && !file.endsWith('/lib/siteConfig.ts'));

/**
 * Drop comments so prose cannot stand in for a gate.
 *
 * `keys:` and `flag:` occur in ordinary sentences — `seo/routes.ts` carries the
 * line ``// Was `flag: 'learn'` — a flag that is on`` — so a tombstone comment
 * left behind by a deleted gate would keep this guard green on nothing at all,
 * which is the exact failure it was rewritten to close.
 *
 * Whole-file rather than line-at-a-time. A line scan starts every line with a
 * clean quote state, so a template literal spanning lines left its continuation
 * looking like bare code: `` `press // to search`; if (navGate('store')) { ``
 * was truncated at the `//` and the live gate on that line vanished. Newlines
 * are preserved through comments so the line-grouped scans below still see a
 * key and its machinery on one line.
 *
 * `'` and `"` close at the newline — JS forbids a raw newline inside them — so
 * a character class like `/['"]/` cannot swallow the rest of the file; only a
 * backtick carries across lines.
 */
function stripComments(source: string): string {
  let out = '';
  let quote: string | null = null;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i]!;
    if (quote) {
      out += char;
      if (char === '\\') {
        const escaped = source[i + 1];
        if (escaped !== undefined) {
          out += escaped;
          i += 1;
        }
      } else if (char === quote) quote = null;
      else if (char === '\n' && quote !== '`') quote = null;
      continue;
    }
    if (char === '/' && source[i + 1] === '/') {
      const newline = source.indexOf('\n', i);
      if (newline === -1) break;
      i = newline - 1;
      continue;
    }
    if (char === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      const body = source.slice(i, end === -1 ? source.length : end + 2);
      out += '\n'.repeat((body.match(/\n/g) ?? []).length);
      if (end === -1) break;
      i = end + 1;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') quote = char;
    out += char;
  }
  return out;
}

/** The single call that gates a nav pill. Non-global so `toMatch` cannot carry `lastIndex` between assertions. */
const NAV_GATE_CALL = /navGate\('([a-z-]+)'\)/;

/** An inline gate literal in the route table, which must live in `ROUTE_FLAG_GATES` instead. */
const INLINE_REQUIRED_FLAGS = /requiredFlags: \{[^}]*keys:/;

/**
 * The nav-gate scan, as one function over source text.
 *
 * The comment stripping lives INSIDE the scan, not at its call site, so the
 * fixture control below runs the same code path the real file goes through.
 * The earlier control called the stripper directly and left the scan free to
 * read raw text: reverting the scan's one line to `readFileSync` restored the
 * whole comment-blindness hole with every test in this file still green.
 */
function navGatedIds(source: string): string[] {
  return [...stripComments(source).matchAll(new RegExp(NAV_GATE_CALL, 'g'))].map(
    (match) => match[1]!,
  );
}

/** The inline-gate-literal scan, as one function over source text, for the same reason. */
function inlineRequiredFlags(source: string): string[] {
  return stripComments(source).match(new RegExp(INLINE_REQUIRED_FLAGS, 'g')) ?? [];
}

/**
 * A nav gate written as a literal flag list rather than through `NAV_FLAG_GATES`.
 *
 * `navGate` reads the table (`gate(NAV_FLAG_GATES[id])`), so it carries no `[`
 * after the paren and is deliberately not matched here: this scan finds only
 * the hand-written ones. Each is paired with the id of the entry it guards —
 * the first `id: '…'` inside its block — because a gate with no id after it is
 * gating something this file cannot name, and a bare list of flag sets would
 * pass just as happily if the gate moved onto the wrong row.
 *
 * The 400-character window is the block, not the file: an unbounded look-ahead
 * would let a gate whose own entry lost its `id` borrow the next entry's and
 * report a pairing that does not exist.
 */
function inlineActionGates(source: string): string[] {
  const stripped = stripComments(source);
  return [...stripped.matchAll(/gate\(\[([^\]]*)\]\)/g)].map((match) => {
    const keys = [...match[1]!.matchAll(/'([a-z_]+)'/g)].map((key) => key[1]!);
    const start = (match.index ?? 0) + match[0].length;
    const id = stripped.slice(start, start + 400).match(/\bid: '([a-z-]+)'/)?.[1];
    return `${id ?? '(no id follows the gate)'}: [${keys.join(', ')}]`;
  });
}

/** The registry's own answer to "which flags does only the browser enforce". */
function clientEnforcedFlags(flags: Readonly<Record<string, { enforcement: string }>>): string[] {
  return Object.keys(flags)
    .filter((key) => flags[key]!.enforcement === 'client')
    .sort();
}

/**
 * The registry's own answer to "does this flag ship as what it claims to be".
 *
 * `lifecycle` is a promise about a surface and `defaultOn` is the only thing
 * that keeps it: a `'ga'` flag nobody has overridden is dark for every learner
 * unless it ships on. `derived` is the one honest exception — the server
 * capability decides what a learner sees: `buildSnapshot` in
 * `internal/platform/featureflags/service.go` seeds `desired` from `DefaultEnabled`, but
 * for a derived flag it then forces `desired = true` when the capability is
 * available and no override exists, and forces `effective = false` whenever the
 * capability is missing. So `DefaultEnabled` is read and never decides the
 * outcome, which is why `run_attestation` is `'ga'` and `defaultOn: false`.
 * `'preview'` is the mirror: a preview flag shipping on is GA by accident.
 *
 * The registry is passed in rather than read from the module so a mutated copy
 * can be fed to the positive controls below.
 */
function lifecycleDefaultViolations(
  flags: Readonly<Record<string, { lifecycle: string; defaultOn: boolean; derived: boolean }>>,
): string[] {
  return Object.keys(flags)
    .filter((key) => {
      const { lifecycle, defaultOn, derived } = flags[key]!;
      if (lifecycle === 'ga' && !derived) return !defaultOn;
      if (lifecycle === 'preview') return defaultOn;
      return false;
    })
    .sort();
}

/**
 * One file's worth of every way a `navGate` call can be present or absent.
 *
 * Three live gates that must be found, and two shapes that must not: a
 * commented-out gate (the R16 defect — `if (true) {` forced the pill on while
 * the scan still read the gate) and one inside a block comment. `swipe` shares
 * its line with a `//` inside a string literal and `store` with a `//` inside a
 * multi-line template, so a stripper that is not quote-aware loses a real gate
 * rather than keeping a dead one.
 *
 * A gate quoted inside a string is NOT among the shapes covered, and the
 * comment here claimed it was: the stripper preserves string contents by
 * design (that is what keeps `swipe` and `store` alive), so `const doc =
 * "navGate('tech')"` would read as a live gate. Nothing in the tree does that,
 * and making the scan string-aware would cost the two cases above, so this is
 * a documented limit rather than a covered case — do not read the fixture as
 * proof of one.
 */
const NAV_SCAN_FIXTURE = [
  "  if (navGate('library')) {",
  "  if (true) { // navGate('tech')",
  '  /* an older shape:',
  "     if (navGate('pricing')) { */",
  "  const hint = 'press // to filter'; if (navGate('swipe')) {",
  '  const help = `',
  "    press // to search`; if (navGate('store')) {",
].join('\n');

/** The same idea for the route table: a live inline literal is found, a quoted or commented one is not. */
const ROUTE_SCAN_FIXTURE = [
  "  home: { requiredFlags: { keys: ['learn'] } },",
  "  // pricing: { requiredFlags: { keys: ['billing'] } },",
  '  /* store: { requiredFlags: { keys: ["store"] } }, */',
].join('\n');

/**
 * The same idea again for hand-written nav gates, with the pairing included.
 *
 * `navGate`'s own definition must not be read as one, a commented or
 * block-commented gate is prose, a gate sharing its line with a `//` inside a
 * string is still a gate, and the id reported must be the one inside the block
 * the gate opens rather than whichever `id:` comes next in the file.
 */
const NAV_ACTION_SCAN_FIXTURE = [
  '  const navGate = (id: NavGatedItemId) => gate(NAV_FLAG_GATES[id]);',
  "  if (gate(['feedback'])) { items.push({ id: 'feedback', label: 'Send feedback' });",
  "  // if (gate(['billing'])) { items.push({ id: 'store' });",
  "  /* if (gate(['dojo'])) { items.push({ id: 'arcade' }); */",
  "  const hint = 'press // to filter'; if (gate(['tech', 'learn'])) {",
  "    items.push({ id: 'tech-help' });",
  "  if (gate(['collab'])) { refreshPresence(); }",
].join('\n');

/**
 * Nav entries that are ACTIONS, not destinations, and the flags they consult.
 *
 * `NAV_FLAG_GATES` cannot hold these: a nav id's gate is read from its ROUTE's
 * gate (`NAV_ITEM_ROUTE`), and an action has no route. So the
 * `feedback` row is gated inline in `navItems.ts`, which is the right call and
 * also the reason it was invisible — deleting `gate(['feedback'])` left every
 * invariant in this file green while a `defaultOn: false` kill switch stopped
 * being a kill switch (with `feedback` off, `App.tsx` mounts no `FeedbackHost`,
 * so the row becomes a click that silently does nothing).
 *
 * Registered here, an inline gate is data a guard can read. The check below is
 * two-way: a declared gate that vanishes from the source fails, and a NEW
 * inline gate that is never declared here fails too, so the next one cannot
 * repeat this.
 */
const NAV_ACTION_GATES: Readonly<Record<string, readonly FeatureFlagKey[]>> = {
  feedback: ['feedback'],
  'replay-walkthrough': ['learn_tour'],
  'page-tour': ['learn_tour'],
  // Opens Profile → Account and scrolls to the referral card (a section, not a route).
  'invite-friends': ['referrals'],
};

/**
 * The flags whose ONLY enforcement point is an open browser tab.
 *
 * `docs/FEATURE-FLAGS.md` § "The propagation window" enumerates this set by
 * hand to explain why the 60s/5min config revalidation is not cosmetic — for
 * these flags there is no second gate behind the UI. The doc even says the list
 * is transcribed and unheld; this is what holds it. Written out rather than
 * derived so that changing a flag's `enforcement` cannot quietly rewrite both
 * sides of the comparison at once.
 *
 * `games` is client-enforced too but is deliberately absent from the doc's
 * enumeration — its consumer is the separate games app — so the check below
 * splits on `app` rather than pretending the two lists are identical.
 */
const CLIENT_ENFORCED_FLAGS: readonly FeatureFlagKey[] = [
  'animation_hub',
  'animation_replay',
  'articles',
  'content_reactions',
  'debug_trace',
  'dojo',
  'experiments',
  'games',
  'global_search',
  'interview_canvas',
  'interview_setup',
  'learn_tour',
  'learning_analytics',
  'memory_alphabet',
  'memory_language',
  'mind_maps',
  'mobile',
  'narration',
  'notebook_skin',
  'pattern_verse',
  'problem_marks',
  'referrals',
  'resume_studio',
  'rooms_studio',
  'scratch',
  'scribble_explainers',
  'similar_problems',
  'typealong',
];

/** Where the hand-written copy of that list lives, for the failure messages. */
const CLIENT_LIST_DOC = 'docs/FEATURE-FLAGS.md § "The propagation window"';

/**
 * Route gates that are genuinely two independent conditions.
 *
 * Empty on purpose. The rule below wants exactly one surface flag per gate so a
 * reader of a single flag row in the admin console can tell whether the route is
 * open. When a route really does need two unrelated flags — say a Store page
 * moved under Learn, gated on `learn` AND `billing` — the wrong fix is to add
 * `learn` to `billing.dependencies`, because `dependencies` is not documentation:
 * both evaluators return `state: 'blocked'` from it, so killing the learning
 * catalog would silently take down `/pricing` and the API's billing enforcement
 * with it. Add the route here instead, and make the console read the full set.
 */
const MULTI_CONDITION_GATES: ReadonlySet<string> = new Set<string>();

/**
 * The keys in a gate that nothing else in that gate depends on.
 *
 * A well-formed gate has exactly one: the surface flag, with every other key
 * reachable from it through `dependencies`. More than one means the gate is
 * really two independent conditions, and evaluating either alone — which is
 * what the admin console and the dashboard do — cannot describe the route.
 */
function surfaceKeys(keys: readonly FeatureFlagKey[]): FeatureFlagKey[] {
  const ancestorsOfOthers = new Set(
    keys.flatMap((key) => featureFlagAncestors(key) as FeatureFlagKey[]),
  );
  return keys.filter((key) => !ancestorsOfOthers.has(key));
}

describe('feature flag invariants', () => {
  it('gives every route gate a registry closure that covers it', () => {
    // `memory_rooms` once declared `dependencies: ['learn']` while its route
    // also required `scenes`, so with `scenes` off the admin console reported
    // the Memory House as effective-on while the page answered "unavailable".
    // The route now matches the header pill (learn + memory_rooms).
    // Anchored: every assertion below lives inside the loop, so an emptied gate
    // table would report success for a tree where no route is gated at all.
    expect(
      Object.keys(ROUTE_FLAG_GATES).length,
      'ROUTE_FLAG_GATES is empty — this invariant asserts nothing',
    ).toBeGreaterThan(0);
    for (const [route, gate] of Object.entries(ROUTE_FLAG_GATES)) {
      // `keys: []` type-checks, and is the natural edit when a flag graduates
      // and is deleted from the registry. Without this the next two lines died
      // on `FEATURE_FLAGS[undefined].dependencies` — a TypeError pointing at the
      // registry, naming neither the route nor the empty gate that caused it.
      expect(
        gate.keys.length,
        `route '${route}' declares an empty gate — remove the ROUTE_FLAG_GATES entry instead, or the route is gated on nothing`,
      ).toBeGreaterThan(0);
      const [surface, ...independent] = surfaceKeys(gate.keys);
      if (MULTI_CONDITION_GATES.has(route)) {
        // Reviewed exception: see the set's comment. Assert it is still one, so
        // the entry cannot outlive the condition that justified it.
        expect(
          independent.length,
          `route '${route}' is listed as multi-condition but now has a single surface flag — drop it from MULTI_CONDITION_GATES`,
        ).toBeGreaterThan(0);
        continue;
      }
      // Taking the union over EVERY maximal key is what made an earlier version
      // of this assertion vacuous: when a route listed two independent flags
      // (then `memory_rooms` and `scenes`), both were maximal and their
      // closures together covered the gate — so the guard passed on the bug.
      expect(
        independent,
        `route '${route}' gates on independent flags [${[surface, ...independent]}] — one of them must depend on the others, or no single flag describes this route`,
      ).toEqual([]);
      const covered = new Set<string>([surface!, ...featureFlagAncestors(surface!)]);
      for (const key of gate.keys) {
        expect(
          covered.has(key),
          `route '${route}' requires '${key}', but the surface flag '${surface}' does not depend on it — evaluating '${surface}' alone would report the route open`,
        ).toBe(true);
      }
    }
  });

  it('keeps the route table on the shared gate table', () => {
    // The comparison below walks ROUTES, so a gate for a route that no longer
    // exists there is never visited: it would sit in the table the generators
    // and the admin console read, gating nothing, and say so by passing.
    expect(
      Object.keys(ROUTES).length,
      'ROUTES is empty — the per-route comparison below checks nothing',
    ).toBeGreaterThan(0);
    for (const route of Object.keys(ROUTE_FLAG_GATES)) {
      expect(
        Object.keys(ROUTES),
        `ROUTE_FLAG_GATES gates '${route}', which is not a route in ROUTES — the entry is dead data no route enforces`,
      ).toContain(route);
    }
    for (const [route, entry] of Object.entries(ROUTES) as [
      AppRoute,
      (typeof ROUTES)[AppRoute],
    ][]) {
      const shared = ROUTE_FLAG_GATES[route as keyof typeof ROUTE_FLAG_GATES];
      if (!entry.requiredFlags) {
        expect(shared, `ROUTE_FLAG_GATES declares '${route}' but the route does not use it`).toBe(
          undefined,
        );
        continue;
      }
      expect(entry.requiredFlags, `route '${route}'`).toStrictEqual(shared);
    }
    // Identity would be the stronger assertion, but the alias and the relative
    // specifier resolve to separate module instances under vitest — so the
    // "no inline literal" half is asserted against the source instead.
    // Positive control on the SCAN, over a fixture: an anchor that can no
    // longer match anything is a no-op that reports success forever, and this
    // one is a bare regex over source text with nothing type-checking its
    // shape. Run through `inlineRequiredFlags` rather than the regex alone so
    // the control also fails if the comment stripping is taken back out —
    // here comment-blindness yields a false FAILURE rather than a false pass,
    // but the two scans should not disagree about what source is.
    expect(
      inlineRequiredFlags(ROUTE_SCAN_FIXTURE),
      'the inline-gate scan must find a live requiredFlags literal and only that one — it now finds ' +
        `${inlineRequiredFlags(ROUTE_SCAN_FIXTURE).length} in a fixture holding one live and two commented`,
    ).toEqual(['requiredFlags: { keys:']);
    const inline = inlineRequiredFlags(readFileSync(join(SRC, 'shell/routing/routes.tsx'), 'utf8'));
    expect(
      inline,
      'routes.tsx declares an inline requiredFlags literal; move it to ROUTE_FLAG_GATES so the generators and the admin console read the same gate',
    ).toEqual([]);
  });

  it('actually gates every entry the nav table declares', () => {
    // Without this, the nav table is a parallel document: `calendly`,
    // `memory-language` and `my-learning` each had an entry whose gate matched
    // its route while the nav rendered them inside an enclosing gate for a
    // DIFFERENT id, so the guard reported agreement about pills nothing gated.
    // Comment-stripped, not raw: `if (true) { // navGate('tech')` left the raw
    // scan reading a live gate where the pill had been forced permanently on,
    // and `npm run check:flags` stayed fully green on an ungated `defaultOn:
    // false` pill. The control runs the SAME function the real scan runs, over
    // a fixture holding every shape at once, so removing the stripping — or
    // making it drop a gate that shares a line with a `//` inside a string —
    // fails here instead of quietly widening what counts as a gate.
    expect(
      navGatedIds(NAV_SCAN_FIXTURE),
      'the nav-gate scan must read exactly the live gates: a commented-out or block-commented gate is prose, and a gate sharing its line with a `//` inside a string is still a gate',
    ).toEqual(['library', 'swipe', 'store']);
    const navBuilderFiles = [
      'shell/chrome/navItems.ts',
      'shell/chrome/navToolsItems.ts',
      'shell/chrome/navMenuGroups.ts',
    ] as const;
    const gated = new Set(
      navBuilderFiles.flatMap((rel) => navGatedIds(readFileSync(join(SRC, rel), 'utf8'))),
    );
    expect(
      gated.size,
      'navItems.ts declares no navGate() calls at all — the scan matched nothing, so every assertion below is vacuous',
    ).toBeGreaterThan(0);
    for (const id of Object.keys(NAV_FLAG_GATES)) {
      expect(
        gated.has(id),
        `navFlags declares a gate for '${id}' that navItems.ts never asks for — the entry is dead data and this invariant would keep passing while the pill goes ungated`,
      ).toBe(true);
    }
    for (const id of gated) {
      expect(Object.keys(NAV_FLAG_GATES), `navItems.ts gates '${id}'`).toContain(id);
    }
  });

  it('holds every action-only nav gate in a table a guard can read', () => {
    // The nav↔route invariants above see only entries with a route. The
    // `feedback` row has none — it opens a dialog — so its gate was written
    // inline, and inline meant unwatched: deleting `gate(['feedback'])` from
    // navItems.ts left all of check:flags green. Same control-first shape as
    // the scans above, run through the SAME function the real scan runs.
    expect(
      inlineActionGates(NAV_ACTION_SCAN_FIXTURE),
      "the action-gate scan must read exactly the live hand-written gates and pair each with its own entry's id: `navGate`'s table lookup is not one, a commented or block-commented gate is prose, and a `//` inside a string does not end the line",
    ).toEqual([
      'feedback: [feedback]',
      'tech-help: [tech, learn]',
      '(no id follows the gate): [collab]',
    ]);
    const declared = Object.entries(NAV_ACTION_GATES)
      .map(([id, keys]) => `${id}: [${keys.join(', ')}]`)
      .sort();
    expect(
      declared.length,
      'NAV_ACTION_GATES is empty — every assertion below is vacuous',
    ).toBeGreaterThan(0);
    const navBuilderFiles = [
      'shell/chrome/navItems.ts',
      'shell/chrome/navToolsItems.ts',
      'shell/chrome/navMenuGroups.ts',
    ] as const;
    const found = navBuilderFiles
      .flatMap((rel) => inlineActionGates(readFileSync(join(SRC, rel), 'utf8')))
      .sort();
    expect(
      found,
      'the hand-written gates in navItems.ts and NAV_ACTION_GATES must be the same set, id for id and flag for flag — a declared gate missing from the source means an action nav row now renders ungated, and a gate in the source missing from here is a new inline gate no invariant watches (register it, and gate a DESTINATION through NAV_FLAG_GATES instead)',
    ).toEqual(declared);
    for (const [id, keys] of Object.entries(NAV_ACTION_GATES)) {
      // An action that acquired a route belongs in the nav↔route table, which
      // checks strictly more than this does.
      expect(
        Object.keys(NAV_ITEM_ROUTE),
        `nav '${id}' is declared as an action but now opens a route — move it to NAV_FLAG_GATES`,
      ).not.toContain(id);
      for (const key of keys) {
        expect(
          FEATURE_FLAG_KEYS as string[],
          `nav action '${id}' consults '${key}', which is not a registry flag`,
        ).toContain(key);
      }
    }
  });

  it('pins the client-enforced flag list the docs enumerate by hand', () => {
    // `enforcement: 'client'` means the open tab is the only enforcement point,
    // which is the entire argument of the propagation-window section. That
    // section lists the flags by name and says outright that nothing holds the
    // list in place. Flipping one flag's enforcement invalidates the prose
    // silently; this is the guard that stops it.
    const derived = clientEnforcedFlags(FEATURE_FLAGS);
    expect(
      derived,
      `the registry's enforcement: 'client' flags changed. ${CLIENT_LIST_DOC} enumerates them by hand to explain why the config revalidation is the only kill-switch path they have — update that list and CLIENT_ENFORCED_FLAGS together`,
    ).toEqual([...CLIENT_ENFORCED_FLAGS].sort());
    // Positive control on the derivation, over a local copy: an assertion that
    // compares two hand-written lists is not reading `enforcement` at all.
    expect(
      clientEnforcedFlags({
        ...FEATURE_FLAGS,
        billing: { ...FEATURE_FLAGS.billing, enforcement: 'client' },
      }),
      "the derivation must read each flag's enforcement field — a flag flipped to client-only in a local copy did not appear",
    ).toContain('billing');
    expect(
      clientEnforcedFlags({
        ...FEATURE_FLAGS,
        learn: { ...FEATURE_FLAGS.learn, enforcement: 'client_server' },
      }),
      "the derivation must read each flag's enforcement field — a flag flipped away from client-only in a local copy still appeared",
    ).not.toContain('learn');

    // And the doc really does enumerate them, so the expected set above cannot
    // drift from the prose it exists to protect.
    const doc = readFileSync(join(SRC, '..', '..', 'docs', 'FEATURE-FLAGS.md'), 'utf8');
    const heading = '## The propagation window';
    const start = doc.indexOf(heading);
    expect(start, `${CLIENT_LIST_DOC}: section heading '${heading}' is gone`).toBeGreaterThan(-1);
    const after = doc.slice(start + heading.length);
    const next = after.indexOf('\n## ');
    const section = next === -1 ? after : after.slice(0, next);
    const marker = "For every `enforcement: 'client'` flag";
    const markerAt = section.indexOf(marker);
    expect(
      markerAt,
      `${CLIENT_LIST_DOC}: the sentence beginning "${marker}" is gone, so the hand-written list this pins cannot be found`,
    ).toBeGreaterThan(-1);
    // The list is the em-dash aside immediately after that phrase.
    const tail = section.slice(markerAt + marker.length);
    const open = tail.indexOf('—');
    const close = tail.indexOf('—', open + 1);
    expect(
      close,
      `${CLIENT_LIST_DOC}: the em-dash aside holding the flag list is gone`,
    ).toBeGreaterThan(0);
    const listed = [...tail.slice(open + 1, close).matchAll(/`([a-z_]+)`/g)]
      .map((match) => match[1]!)
      .sort();
    // The games app reads the same site config from its own tree, so the doc
    // names it in a separate aside rather than in the list. Split on `app` here
    // rather than hardcoding 'games', or a second external flag would have to
    // be remembered in two places.
    const external = CLIENT_ENFORCED_FLAGS.filter((key) => FEATURE_FLAGS[key].app === 'games');
    expect(
      listed,
      `${CLIENT_LIST_DOC} enumerates a different set of client-enforced flags than the registry holds`,
    ).toEqual([...CLIENT_ENFORCED_FLAGS].filter((key) => !external.includes(key)).sort());
    for (const key of external) {
      expect(
        section,
        `${CLIENT_LIST_DOC}: '${key}' is client-enforced and left out of the list because it belongs to the games app — the section must still account for it somewhere`,
      ).toContain(`\`${key}\``);
    }
    expect(
      listed.length,
      `${CLIENT_LIST_DOC}: the aside names no flags — this assertion checked nothing`,
    ).toBeGreaterThan(0);
  });

  it('ships every flag as the lifecycle it claims', () => {
    // `mind_maps` was 'ga' + defaultOn: false for two weeks — flipped by one
    // unexplained line inside a draft-persistence refactor (9afe8bdea) — so the
    // deck at /learn/mind-maps, its nav row and its landing/pricing footer links
    // were dark for every learner while the registry called the surface shipped.
    // Nothing here could see it: the flag has a route gate, a nav gate and real
    // consumers, so every other invariant in this file stayed green.
    expect(
      lifecycleDefaultViolations(FEATURE_FLAGS),
      "a 'ga' flag must ship defaultOn: true — only a `derived` flag may ship off, because its server capability decides the value — and a 'preview' flag must ship defaultOn: false",
    ).toEqual([]);

    // Positive controls over a local copy: an assertion that only ever compares
    // [] to [] would survive the derivation being deleted.
    expect(
      lifecycleDefaultViolations({
        ...FEATURE_FLAGS,
        dojo: { ...FEATURE_FLAGS.dojo, defaultOn: false },
      }),
      "the derivation must catch a 'ga' flag shipping off",
    ).toContain('dojo');
    expect(
      lifecycleDefaultViolations({
        ...FEATURE_FLAGS,
        mobile: { ...FEATURE_FLAGS.mobile, defaultOn: true },
      }),
      "the derivation must catch a 'preview' flag shipping on",
    ).toContain('mobile');
    expect(
      lifecycleDefaultViolations(FEATURE_FLAGS),
      'a derived flag is the documented exception — run_attestation is ga + defaultOn: false on purpose',
    ).not.toContain('run_attestation');

    // Non-vacuity, per branch: a registry that lost every 'ga' or every
    // 'preview' flag would otherwise pass by checking nothing.
    expect(
      FEATURE_FLAG_KEYS.filter(
        (key) => FEATURE_FLAGS[key].lifecycle === 'ga' && !FEATURE_FLAGS[key].derived,
      ).length,
      "no non-derived 'ga' flag exists — the first half of this rule checked nothing",
    ).toBeGreaterThan(0);
    expect(
      FEATURE_FLAG_KEYS.filter((key) => FEATURE_FLAGS[key].lifecycle === 'preview').length,
      "no 'preview' flag exists — the second half of this rule checked nothing",
    ).toBeGreaterThan(0);
  });

  it('has at least one real gate for every flag', () => {
    // A bare substring scan is not a consumer check: most of these keys are also
    // entitlement ids, route ids, analytics enum members and tag literals, so
    // `learn` matched 46 files that gate nothing. Deleting `memorization`'s only
    // gate left the scan green on a billing union member. The literal now has to
    // appear alongside something that actually reads a flag.
    // `flags?[:=]` and `gate(` matter as much as the hook names: prettier wraps
    // `<FeatureGate flags={['x']}>` so the key lands on a line holding neither
    // the component name nor a hook, and the documented one-liner would have
    // started failing this guard the first time it was formatted.
    //
    // A previous alternative, `^\s*'?[\w-]+'?:\s*\[`, was here to admit a
    // gate-table row (`library: ['learn'],` in navFlags.ts) that carries no
    // machinery word — but it admits ANY `identifier: [` line, and the tree is
    // full of them: `features: ['canvas', 'learn', …]` (entitlement unions),
    // `modes: ['learn']` (panelRegistry), `categoryIds: ['mobile', …]` (tech
    // skills content), `columns: [{ kinds: ['scenes'] }]`. It re-opened the very
    // hole the comment above claims to have closed: replacing
    // `useFeatureFlag('memorization')` with `true` — deleting the flag's ONLY
    // real gate — left this test green on `billingApi.ts`'s feature union.
    // The gate tables are imported here as data, so they never needed a text
    // scan at all.
    const MACHINERY =
      /useFeatureFlag|useFeatureGate|isFeatureEnabled|featureFlagDecision|FeatureGate|requiredFlags|featureflags\.|gate\(|flags?\s*[:=]|keys:/;
    const tabled = new Set<string>([
      ...Object.values(NAV_FLAG_GATES).flat(),
      ...Object.values(ROUTE_FLAG_GATES).flatMap((gate) => gate.keys),
    ]);
    const consumers = CONSUMER_FILES.map((file) => ({
      source: readFileSync(file, 'utf8'),
      lines: undefined as string[] | undefined,
    }));
    let checked = 0;
    for (const key of FEATURE_FLAG_KEYS) {
      // The games arcade is a separate app reading the same site config; there
      // is deliberately nothing in this tree that consumes it. Likewise, when a
      // sibling suite repo is not checked out (detached OSS mode), its flags
      // are consumed in that sibling repo rather than here.
      if (FEATURE_FLAGS[key].app === 'games') continue;
      if (!HAS_ERP_SRC && key.startsWith('erp_')) continue;
      if (!HAS_JOBS_SRC && FEATURE_FLAGS[key].group === 'jobs') continue;
      checked += 1;
      const gated =
        tabled.has(key) ||
        consumers.some((consumer) => {
          if (!consumer.source.includes(`'${key}'`)) return false;
          consumer.lines ??= stripComments(consumer.source).split('\n');
          return consumer.lines.some((line) => line.includes(`'${key}'`) && MACHINERY.test(line));
        });
      expect(
        gated,
        `flag '${key}' gates nothing — its key appears in the tree, but never beside a flag read and never in a gate table. Either gate a surface with it or delete it.`,
      ).toBe(true);
    }
    // The `games` skip is the one exemption; if it ever swallowed the registry
    // this loop would assert nothing and say so by passing.
    expect(checked, 'every flag was skipped as a games flag — nothing was checked').toBeGreaterThan(
      FEATURE_FLAG_KEYS.length / 2,
    );
  }, 60_000);

  it('publishes every mirrored flag into the store that reads it', () => {
    // Asserting `FEATURE_FLAG_KEYS` contains `mirror.flag` could never fail —
    // the field is typed `FeatureFlagKey`. What is worth proving is that the
    // real module stores move, because a mirror that silently stopped
    // publishing is invisible to every other check: the hooks would keep
    // reading the flag correctly while code outside React held the old value.
    // Keyed on `mirror.label`, not `mirror.flag`: two mirrors ride the same
    // `notebook_skin` flag, so keying on the flag let the lesson-skin reader
    // stand in for the problem-skin one. Replacing the problem-skin publisher
    // with `() => setNotebookProblemSkinEnabled(true)` kept this whole suite
    // green — and that mirror is the ONLY enforcement `notebook_skin` has over
    // a store that defaults on, so the kill switch was dead with nothing to say
    // so. One reader per mirror, one mirror per reader.
    //
    // The flag each store follows is written down HERE, not read off the mirror
    // being tested, and the configs below turn the flags on one at a time. An
    // all-true/all-false publish moved every store together no matter which key
    // drove it: rebinding the problem-skin mirror to `flag: 'learn'` — silently
    // pointing a kill switch at an unrelated flag — kept all 8 tests green.
    const runtime = createTestRuntime();
    const readers: [string, FeatureFlagKey, () => boolean][] = [
      [
        'notebook lesson skin',
        'notebook_skin',
        () => isNotebookSkinLesson(FIRST_NOTEBOOK_LESSON_ID, runtime),
      ],
      [
        'notebook problem skin',
        'notebook_skin',
        () => isNotebookProblemSkinItem(ANY_PROBLEM_ID, runtime),
      ],
      ['trusted-run attestation', 'run_attestation', () => isRunAttestationEnabled(runtime)],
      ['experiments lab', 'experiments', () => isExperimentsEnabled(runtime)],
      ['code execution', 'code_runner', () => isCodeRunnerEnabled(runtime)],
      ['referral claim', 'referrals', () => isReferralsEnabled(runtime)],
    ];
    const configOf = (isOn: (key: FeatureFlagKey) => boolean) => ({
      featureFlags: Object.fromEntries(FEATURE_FLAG_KEYS.map((key) => [key, isOn(key)])),
    });
    const enabled = (config: ReturnType<typeof configOf>, key: FeatureFlagKey) =>
      isFeatureFlagEnabled(config, key, { configTrusted: true });
    // Ancestors ride along with their flag: `notebook_skin` depends on `learn`,
    // so a config with `learn` off says nothing about the mirror.
    const configs: { what: string; config: ReturnType<typeof configOf> }[] = [
      { what: 'every flag on', config: configOf(() => true) },
      { what: 'every flag off', config: configOf(() => false) },
      ...[...new Set(readers.map(([, flag]) => flag))].map((target) => {
        const on = new Set<FeatureFlagKey>([target, ...featureFlagAncestors(target)]);
        return {
          what: `only '${target}' and its dependencies on`,
          config: configOf((key) => on.has(key)),
        };
      }),
    ];
    for (const { what, config } of configs) {
      publishFlagMirrors(config, true, runtime);
      for (const [label, flag, read] of readers) {
        expect(read(), `mirror '${label}' must follow '${flag}' — ${what}`).toBe(
          enabled(config, flag),
        );
      }
    }
    // The published configs have to actually separate the flags, or the loop
    // above degenerates back into the uniform publish it replaced and a mirror
    // bound to the wrong key passes. Two mirrors legitimately ride the same
    // flag, so only distinct pairs are required to differ somewhere.
    for (const [labelA, flagA] of readers) {
      for (const [labelB, flagB] of readers) {
        if (flagA === flagB) continue;
        expect(
          configs.some(({ config }) => enabled(config, flagA) !== enabled(config, flagB)),
          `no published config tells '${flagA}' (${labelA}) apart from '${flagB}' (${labelB}) — a mirror bound to the wrong one would still pass`,
        ).toBe(true);
      }
    }
    // Every registered mirror must be one of the stores asserted above, or a new
    // mirror could be added and never covered. Asserted both ways, and on the
    // flag as well as the label, so a rebinding shows up here too.
    expect(
      [...FLAG_MIRRORS].map((mirror) => `${mirror.flag} → ${mirror.label}`).sort(),
      'the registered mirrors and the readers asserted above must be the same set, flag for flag and label for label',
    ).toEqual(readers.map(([label, flag]) => `${flag} → ${label}`).sort());
    expect(
      FLAG_MIRRORS.length,
      'no mirrors registered — every assertion above is vacuous',
    ).toBeGreaterThan(0);
  });

  it('documents only commands that exist', () => {
    // The gates table in FEATURE-FLAGS.md is the first thing anyone reads when a
    // flag check fails, and it had already drifted into naming a script that
    // does not run the assertion it credited. Docs are not executable, but a
    // command name is.
    const doc = readFileSync(join(SRC, '..', '..', 'docs', 'FEATURE-FLAGS.md'), 'utf8');
    const scripts = JSON.parse(readFileSync(join(SRC, '..', 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    const named = [...doc.matchAll(/`npm run ([\w:-]+)`/g)].map((match) => match[1]!);
    expect(
      named.length,
      'FEATURE-FLAGS.md names no `npm run` command — the loop below checks nothing',
    ).toBeGreaterThan(0);
    for (const name of new Set(named)) {
      expect(Object.keys(scripts.scripts), `FEATURE-FLAGS.md names \`npm run ${name}\``).toContain(
        name,
      );
    }
  });

  it('keeps release flags and PostHog experiments in separate namespaces', () => {
    // Two systems, one word. A release flag is an operator kill switch stored in
    // Postgres; an experiment is a per-visitor assignment from PostHog behind
    // analytics consent. A shared key would let one silently answer for the other.
    const experiments = Object.keys(EXPERIMENT_VARIANTS);
    // Asserting non-membership alone was unfalsifiable: experiment keys are
    // kebab-case and flag keys must be snake_case (the Go generator PascalCases
    // on `_`), so no experiment COULD collide — the naming convention was doing
    // all the work silently, and nothing held it in place.
    expect(experiments.length).toBeGreaterThan(0);
    for (const experiment of experiments) {
      expect(
        experiment,
        `experiment '${experiment}' must stay kebab-case so it cannot collide with a snake_case flag key`,
      ).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)+$/);
      expect(FEATURE_FLAG_KEYS as string[]).not.toContain(experiment);
    }
    for (const key of FEATURE_FLAG_KEYS) {
      expect(key, `flag '${key}' must stay snake_case`).toMatch(/^[a-z][a-z0-9_]*$/);
    }
  });
});
