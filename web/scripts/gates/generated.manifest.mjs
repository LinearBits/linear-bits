/**
 * The registry of every artifact this package generates from a source in the tree.
 *
 * WHY THIS FILE EXISTS
 *
 * `check:generated` in package.json is a hand-typed sequence of check-script
 * names. Nothing connected that string to the generators themselves: a new
 * `build-*.mts` with a `--check` mode that its author forgot to add to the
 * sequence produced an artifact that no gate ever compared against its source.
 * The artifact then drifts silently — forever, and invisibly, because the only
 * evidence of the omission is a name missing from a string nobody re-reads.
 *
 * Declaring every generator here turns that omission into a failing gate:
 * `check-generated-wiring.mjs` scans `scripts/` and `server/` for modules that
 * handle `--check`, and fails when one of them is not registered below, or when
 * this registry and the `check:generated` string disagree in either direction.
 *
 * HOW AN ENTRY MAPS TO package.json
 *
 * The check command is DERIVED from the entry, not copied from package.json,
 * so the two cannot drift:
 *
 *     <env…> <runner> <runnerArgs…> <entry> [<separator>] <extraArgs…> --check
 *
 *   - runner:    `vite-node` for a `.mts` entry, `node` for `.mjs`/`.js`.
 *   - separator: `--` for vite-node (it needs one to forward script flags),
 *                nothing for node. `argSeparator` overrides where an existing
 *                script disagrees; it is an override, never a new convention.
 *   - env:       `{ VITEST: '1' }` renders as a `VITEST=1 ` prefix. An empty
 *                value is meaningful (`NAME=` unsets it).
 *   - extraArgs: flags the CHECK invocation needs before `--check`. The build
 *                script may or may not take the same ones — `--hidden` selects
 *                the same artifact in both directions, `--from-static` only
 *                constrains the check — so the build script is verified by the
 *                weaker assertion that it exists and runs this same entry.
 *
 * FIELDS
 *
 * @typedef {object} GeneratedArtifact
 * @property {string} id            Stable kebab-case key; also the key used by
 *                                  GENERATED_WIRING_EXCEPTIONS.
 * @property {string | null} npmScript   Script that WRITES the artifact, or null
 *                                  when regeneration has no npm entry point.
 * @property {string | null} checkScript Script that compares the artifact with
 *                                  its source, or null when the generator has
 *                                  no `--check` mode at all.
 * @property {string} entry         Module path, relative to web/.
 * @property {string} [prelude]     Command the check runs first, joined with
 *                                  ` && ` (e.g. the content-sync step).
 * @property {Record<string, string>} env      Environment prefix of the check
 *                                  command (usually empty).
 * @property {string[]} [runnerArgs] Flags for the runner before the entry.
 * @property {string[]} extraArgs   Flags the check command passes before
 *                                  `--check` (usually empty).
 * @property {string[]} outputs     Paths this generator writes, relative to the
 *                                  MONOREPO root. A trailing `/` means "this
 *                                  directory", for generators that emit a
 *                                  variable number of shards. Every in-repo
 *                                  output must be committed, or a fresh
 *                                  checkout builds something different from
 *                                  what production ships.
 * @property {boolean} gated        Whether `check:generated` runs its check.
 *                                  `false` requires a GENERATED_WIRING_EXCEPTIONS
 *                                  reason.
 * @property {string} [argSeparator] Override for the derived `--` separator.
 */

/**
 * Path prefixes (monorepo-root-relative) that belong to a sibling repository.
 * The native Learn app's generated data lives in the sibling linear-mobile
 * checkout (`apps/linear-learn/`); its generators skip that output when it is absent. The
 * Designed-Asset workstation mirrors live in the sibling linear-memory-language checkout.
 * The hidden judge corpus lives in the private checkout and never in this repo.
 * A path declared foreign that this repo tracks means this list is stale.
 */
export const FOREIGN_OUTPUT_ROOTS = [
  '../linear-mobile/',
  '../linear-memory-language/',
  '../linear-private/',
];

/**
 * Every generator, in the order `check:generated` runs them (the order encodes
 * real dependencies — plugin metadata before the briefs that read it — so
 * keeping the two lists aligned by eye stays possible). Exempt entries follow
 * the gated ones.
 *
 * @type {GeneratedArtifact[]}
 */
export const GENERATED_ARTIFACTS = [
  {
    id: 'plugin-meta',
    npmScript: 'build-plugin-meta',
    checkScript: 'check-plugin-meta',
    entry: 'scripts/generators/build-plugin-meta.mts',
    env: {},
    runnerArgs: ['--options.deps.external=lucide-react'],
    extraArgs: [],
    outputs: [
      'web/src/plugins/_generated/pluginMeta.ts',
      'web/src/plugins/_generated/pluginMetaSummary.ts',
      'web/src/plugins/_generated/courses.ts',
      'web/src/lib/_generated/packProblemMeta.ts',
      'web/src/lib/_generated/packActivation.ts',
      'web/src/lib/_generated/packProblemLinks.ts',
    ],
    gated: true,
    buildGenerated: true,
  },
  {
    id: 'themes',
    npmScript: 'generate-themes',
    checkScript: 'check-themes',
    entry: 'scripts/generators/generate-themes.mjs',
    env: {},
    extraArgs: [],
    outputs: [
      'web/src/styles/themes/index.css',
      'web/src/styles/themes/mint-saas.css',
      'web/src/styles/themes/sources/index.ts',
      // Ids, labels and font requests, split off sources/index.ts so the boot
      // graph can import them without tripping check-boot-imports' ban on
      // styles/themes/sources.
      'web/src/styles/themes/catalog.generated.ts',
    ],
    gated: true,
  },
  {
    id: 'company-interviews',
    npmScript: 'build:company-interviews',
    checkScript: 'check:company-interviews',
    entry: 'scripts/generators/build-company-interviews.mts',
    // The builder imports the authoring catalog's test-support entry point,
    // which only resolves under VITEST.
    env: { VITEST: '1' },
    extraArgs: [],
    outputs: [],
    optionalOutputs: [
      'web/src/content/companyInterviews.data.json',
      'backend/private/company-interviews/frequency.json',
      'web/scripts/data/company-interviews/coverage.json',
    ],
    gated: true,
  },
  {
    id: 'problem-briefs',
    npmScript: 'build-problem-briefs',
    checkScript: 'check-problem-briefs',
    entry: 'scripts/generators/build-problem-briefs.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/src/content/_generated/problemBriefs.ts'],
    gated: true,
  },
  {
    id: 'free-practice-runner-cases',
    npmScript: 'build-free-practice-runner-cases',
    checkScript: 'check-free-practice-runner-cases',
    entry: 'scripts/generators/build-free-practice-runner-cases.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/src/content/_generated/freePracticeRunnerCases.ts'],
    gated: true,
  },
  {
    id: 'read-tier-public-briefs',
    npmScript: 'build-read-tier-public-briefs',
    checkScript: 'check-read-tier-public-briefs',
    entry: 'scripts/generators/build-read-tier-public-briefs.mts',
    env: {},
    extraArgs: [],
    outputs: [
      'web/src/content/_generated/readTierPublicBriefs.ts',
      'web/src/content/_generated/readTierPublicBriefShards/',
    ],
    gated: true,
  },
  {
    id: 'problem-dojo-seeds',
    npmScript: 'build-problem-dojo-seeds',
    checkScript: 'check-problem-dojo-seeds',
    entry: 'scripts/generators/build-problem-dojo-seeds.mts',
    env: {},
    extraArgs: [],
    outputs: [
      // Sharded: PROBLEM_DOJO_SEED_SHARD_COUNT files plus the plugin-id list.
      'web/src/content/dojo/problem/_generated/',
      'web/src/content/dojo/problem-arcade/_generated/problemArcadeIndex.ts',
    ],
    gated: true,
  },
  {
    id: 'native-image-quizzes',
    npmScript: 'export-native-image-quizzes',
    checkScript: 'check-native-image-quizzes',
    entry: 'scripts/generators/export-native-image-quizzes.mts',
    env: {},
    extraArgs: [],
    outputs: ['../linear-mobile/apps/linear-learn/src/data/dataStructureImageQuizzes.ts'],
    gated: true,
  },
  {
    id: 'recall-dojos',
    npmScript: 'export-recall-dojos',
    checkScript: 'check-recall-dojos',
    entry: 'scripts/generators/export-recall-dojos.mts',
    env: {},
    extraArgs: [],
    outputs: [
      'backend/internal/domains/learning/learning/recall_dojos.json',
      '../linear-mobile/apps/linear-learn/src/data/recallDojoPluginIds.ts',
    ],
    gated: true,
  },
  {
    id: 'problem-memory-index',
    npmScript: 'build-problem-memory-index',
    checkScript: 'check-problem-memory-index',
    entry: 'scripts/generators/build-problem-memory-index.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/src/content/_generated/problemMemoryIndex.ts'],
    gated: true,
  },
  {
    id: 'problem-memory-rooms',
    npmScript: 'build-problem-memory-rooms',
    checkScript: 'check-problem-memory-rooms',
    entry: 'scripts/generators/build-problem-memory-rooms.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/src/content/_generated/problemMemoryRoomIndex.ts'],
    gated: true,
  },
  {
    id: 'memory-room-grammar',
    npmScript: 'build-memory-room-grammar',
    checkScript: 'check-memory-room-grammar',
    entry: 'scripts/generators/build-memory-room-grammar.mts',
    env: {},
    extraArgs: [],
    outputs: [
      'web/src/content/_generated/memoryRoomGrammar.ts',
      'web/src/content/_generated/memoryLanguageShowcase.ts',
    ],
    gated: true,
  },
  {
    id: 'memory-room-specs',
    npmScript: 'build-memory-room-specs',
    checkScript: 'check-memory-room-specs',
    entry: 'scripts/generators/build-memory-room-specs.mts',
    env: {},
    extraArgs: [],
    outputs: [
      // One shard per setting, plus the shard barrel.
      'web/src/content/_generated/memoryRoomSpecs/',
      'web/src/content/_generated/memoryRoomSpecIdentities.ts',
      'web/src/content/_generated/memoryRoomSpecIndex.ts',
      'web/src/content/_generated/memoryRoomLexicon.ts',
    ],
    gated: true,
  },
  {
    id: 'memory-language-inference-assets',
    npmScript: 'build-memory-language-inference-assets',
    checkScript: 'check-memory-language-inference-assets',
    entry: 'scripts/generators/build-memory-language-inference-assets.mts',
    env: {},
    extraArgs: [],
    // Writes only into the Designed-Asset workstation in ../linear-memory-language; the
    // canonical source (linear-memory-language/docs/memory-room-grammar.md) stays hand-authored.
    outputs: [
      '../linear-memory-language/catalog/designed/memory-language/',
      '../linear-memory-language/catalog/designed/assets/asset-index.json',
    ],
    gated: true,
  },
  {
    id: 'memory-language-cipher-art',
    npmScript: 'build-memory-language-cipher-art',
    checkScript: 'check-memory-language-cipher-art',
    entry: 'scripts/generators/build-memory-language-cipher-art.mts',
    env: {},
    extraArgs: [],
    outputs: [
      'web/src/content/_generated/memoryLanguageCipherArt.ts',
      // Cropped webp thumbs and sheets, keyed by cipher entry.
      'web/public/assets/memory-language/cipher/',
    ],
    gated: true,
  },
  {
    id: 'memory-language-quiz-sources',
    npmScript: 'build-memory-language-quiz-sources',
    checkScript: 'check-memory-language-quiz-sources',
    entry: 'scripts/generators/build-memory-language-quiz-sources.mts',
    env: {},
    extraArgs: [],
    outputs: [
      'web/src/content/_generated/memoryLanguageQuizImages.ts',
      'web/public/assets/memory-language/quiz/',
    ],
    gated: true,
  },
  {
    // Learner-only quiz copy for the 2026-10-24 public Memory Language page,
    // stripped of authoring constraints, budgets and render prompts.
    id: 'memory-language-public-quiz',
    npmScript: 'build-memory-language-public-quiz',
    checkScript: 'check-memory-language-public-quiz',
    entry: 'scripts/generators/build-memory-language-public-quiz-2026-10-24.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/src/content/_generated/memoryLanguagePublicInferences2026_10_24.ts'],
    gated: true,
  },
  {
    // The published chapters as plain data, ahead of flag-impact and
    // seo-assets, which prerender the chapter routes from it.
    id: 'memory-language-chapters',
    npmScript: 'build-memory-language-chapters',
    checkScript: 'check-memory-language-chapters',
    entry: 'scripts/generators/build-memory-language-chapters.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/src/content/_generated/memoryLanguageChapters.ts'],
    gated: true,
  },
  {
    id: 'memory-language-book',
    npmScript: 'build-memory-language-book',
    checkScript: 'check-memory-language-book',
    entry: 'scripts/generators/build-memory-language-book.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/src/content/_generated/memoryLanguageBook.ts'],
    optionalOutputs: [
      'web/public/downloads/memory-language-book.pdf',
      'web/public/downloads/memory-language-book-cover.webp',
      'web/public/downloads/memory-language-book.json',
      'web/public/downloads/memory-language-diagrams/',
    ],
    gated: true,
  },
  {
    id: 'content-sql',
    npmScript: 'export-content-sql',
    checkScript: 'check-content-sql',
    entry: 'scripts/generators/export-content-sql.mts',
    env: {},
    extraArgs: [],
    outputs: ['backend/db/seeds/content_seed.sql'],
    gated: true,
  },
  {
    id: 'browse-taxonomy',
    npmScript: 'export-browse-taxonomy',
    checkScript: 'check-browse-taxonomy',
    entry: 'scripts/generators/export-browse-taxonomy.mjs',
    runner: 'vite-node',
    env: { CODE_RUNNER_DISABLED: '1' },
    extraArgs: [],
    outputs: ['backend/internal/domains/learning/content/browse_taxonomy.json'],
    gated: true,
  },
  {
    id: 'pack-catalog',
    npmScript: 'build-pack-catalog',
    checkScript: 'check-pack-catalog',
    entry: 'scripts/generators/build-pack-catalog.mts',
    prelude: 'node ../scripts/ensure-content-sync.mjs',
    env: {},
    extraArgs: ['../backend/packs/catalog.json'],
    outputs: ['backend/packs/catalog.json', 'backend/packs/released-ids.json'],
    gated: true,
  },
  {
    id: 'enrichment-sql',
    npmScript: 'export-enrichment-sql',
    checkScript: 'check-enrichment-sql',
    entry: 'scripts/generators/export-enrichment-sql.mts',
    env: {},
    extraArgs: [],
    outputs: ['backend/db/seeds/enrichment_seed.sql'],
    gated: true,
  },
  {
    id: 'memory-room-specs-sql',
    npmScript: 'export-memory-room-specs-sql',
    checkScript: 'check-memory-room-specs-sql',
    entry: 'scripts/generators/export-memory-room-specs-sql.mts',
    env: {},
    extraArgs: [],
    outputs: ['backend/db/seeds/memory_room_seed.sql'],
    gated: true,
  },
  {
    id: 'memory-room-book',
    npmScript: 'export-memory-room-book',
    // Both directions run the same module: it shells out to the backend's own
    // exporter, which owns the embedded book.
    checkScript: 'check-memory-room-book',
    entry: 'scripts/generators/check-memory-room-book.mts',
    env: {},
    extraArgs: [],
    outputs: ['backend/internal/domains/learning/learning/memory_room_book.json'],
    gated: true,
  },
  {
    id: 'content-snapshot',
    npmScript: 'pull-content-snapshot',
    checkScript: 'check-content-snapshot',
    entry: 'scripts/generators/pull-content-snapshot.mts',
    env: {},
    // The gate must compare against the static catalog, never a live API that
    // would make the result depend on what production happens to hold.
    extraArgs: ['--from-static'],
    outputs: [
      'web/src/content/_generated/offlineSnapshot.ts',
      'web/src/content/_generated/offlineCatalogSnapshot.ts',
      'web/src/content/_generated/offlineLessonIds.ts',
    ],
    gated: true,
  },
  {
    id: 'code-echoes',
    npmScript: 'build-code-echoes',
    checkScript: 'check-code-echoes',
    entry: 'scripts/generators/build-code-echoes.mts',
    env: {},
    extraArgs: [],
    outputs: [
      'web/src/content/_generated/codeEchoes.ts',
      'web/src/content/_generated/echoConceptSources.ts',
    ],
    gated: true,
  },
  {
    id: 'depth-room-language-steps',
    npmScript: 'build-depth-room-language-steps',
    checkScript: 'check-depth-room-language-steps',
    entry: 'scripts/generators/build-depth-room-language-steps.mts',
    env: {},
    extraArgs: [],
    // The index of lazy shard loaders, then one shard per room-id hash bucket.
    outputs: [
      'web/src/content/_generated/depthRoomLanguageSteps.ts',
      'web/src/content/_generated/depthRoomLanguageSteps/',
    ],
    gated: true,
  },
  {
    id: 'tech-skills',
    npmScript: 'export-tech-skills',
    checkScript: 'check-tech-skills',
    entry: 'scripts/generators/export-tech-skills.mts',
    env: {},
    extraArgs: [],
    outputs: [
      'backend/internal/domains/learning/techskills/tech_skills.json',
      '../linear-mobile/apps/linear-learn/src/lib/techEncyclopedia.catalog.json',
    ],
    gated: true,
  },
  {
    id: 'depth-rooms',
    npmScript: 'export-depth-rooms',
    checkScript: 'check-depth-rooms',
    entry: 'scripts/generators/export-depth-rooms.mts',
    runnerArgs: ['--mode', 'production'],
    env: { NODE_ENV: 'production' },
    extraArgs: [],
    outputs: [
      'backend/internal/domains/learning/learning/depth_rooms.json',
      'web/src/surfaces/learning/learn/memory-room/localDepthRoomSpecs.generated.ts',
    ],
    gated: true,
  },
  {
    // Big O City's room index, from the published problem-room selections.
    id: 'big-o-city-rooms',
    npmScript: 'build:big-o-city-rooms',
    checkScript: 'check:big-o-city-rooms',
    entry: 'scripts/generators/build-big-o-city-rooms.mjs',
    env: {},
    extraArgs: [],
    outputs: ['web/public/erp-apps/big-o-city/data/rooms.json'],
    gated: true,
  },
  {
    id: 'scene-book',
    npmScript: 'export-scene-book',
    checkScript: 'check-scene-book',
    entry: 'scripts/generators/export-scene-book.mts',
    env: {},
    extraArgs: [],
    outputs: ['backend/internal/domains/learning/learning/scene_book.json'],
    gated: true,
  },
  {
    id: 'scribble-specs',
    npmScript: 'export-scribble-specs',
    checkScript: 'check-scribble-specs',
    entry: 'scripts/generators/export-scribble-specs.mts',
    env: {},
    extraArgs: [],
    outputs: [
      'backend/internal/domains/learning/content/scribble_specs.json',
      'web/src/content/_generated/scribbleSpecIds.ts',
    ],
    gated: true,
  },
  {
    id: 'scene-book-thumbnails',
    npmScript: 'build-scene-book-thumbnails',
    checkScript: 'check-scene-book-thumbnails',
    entry: 'scripts/generators/build-scene-book-thumbnails.mts',
    env: {},
    extraArgs: [],
    outputs: [
      // The webp plates under public/catalog/learn-scenes/ were all retired
      // with the problem illustrations (migrations 326/327); the generator
      // writes none, so the directory is no longer a committed output.
      'web/src/content/_generated/sceneBookThumbnails.ts',
    ],
    gated: true,
  },
  {
    id: 'similar-problems',
    npmScript: 'build-similar-problems',
    checkScript: 'check-similar-problems',
    entry: 'scripts/generators/build-similar-problems.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/src/content/_generated/similarProblems.ts'],
    gated: true,
  },
  {
    id: 'feature-flags',
    npmScript: 'build-feature-flags',
    checkScript: 'check-feature-flags',
    entry: 'scripts/generators/build-feature-flags.mts',
    env: {},
    extraArgs: [],
    // The TS registry is the source; both outputs are the Go mirror of it.
    outputs: [
      'backend/internal/platform/featureflags/catalog.json',
      'backend/internal/platform/featureflags/catalog_generated.go',
    ],
    gated: true,
  },
  {
    id: 'flag-impact',
    npmScript: 'build-flag-impact',
    checkScript: 'check-flag-impact',
    entry: 'scripts/generators/build-flag-impact.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/src/lib/_generated/featureFlagImpact.ts'],
    gated: true,
  },
  {
    id: 'articles',
    npmScript: 'articles:import',
    checkScript: 'articles:check',
    entry: 'scripts/article-studio/import-articles.mjs',
    env: {},
    extraArgs: [],
    // Ahead of seo-assets, which prerenders these modules into the route shells.
    outputs: [
      'web/src/surfaces/learning/article-studio/generated/',
      'web/public/articles/feed.xml',
    ],
    gated: true,
  },
  {
    // One JPEG social card per public statement page, composited from the
    // problem's published painting. Ahead of seo-assets, whose shells point
    // og:image at these files and refuse to build without them. --check asserts
    // presence and size only: sharp's bytes vary across libvips builds.
    id: 'og-problem-images',
    npmScript: 'build:og-problem-images',
    checkScript: 'check:og-problem-images',
    entry: 'scripts/generators/build-og-problem-images.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/public/og/problems/'],
    gated: true,
  },
  {
    // Type Along memory-note profiles for the Arrays, Graphs and DP problems,
    // derived from the memorize data and graph memory cards.
    id: 'typealong-memory-profiles',
    npmScript: 'build:typealong-memory-profiles',
    checkScript: 'check:typealong-memory-profiles',
    entry: 'scripts/generators/build-typealong-memory-profiles.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/src/surfaces/learning/learn/studio/components/typealong/broadMemoryProfiles.ts'],
    gated: true,
  },
  {
    // Published depth rooms' walk cards, so production never loads the authoring
    // module that carries every room's code, facts and probes.
    id: 'depth-room-summaries',
    npmScript: 'build:depth-room-summaries',
    checkScript: 'check:depth-room-summaries',
    entry: 'scripts/generators/build-depth-room-summaries.mts',
    env: {},
    extraArgs: [],
    outputs: ['web/src/surfaces/learning/learn/memory-room/depthRoomSummaries.generated.ts'],
    gated: true,
  },
  {
    // Every page's `*.route.ts` declaration, collected into the route tables, the
    // SEO rows and the production server's path allowlist: one file per page.
    id: 'route-manifest',
    npmScript: 'build:route-manifest',
    checkScript: 'check:route-manifest',
    entry: 'scripts/generators/build-route-manifest.mts',
    env: {},
    extraArgs: [],
    outputs: [
      'web/src/lib/navigation/routeManifest.generated.ts',
      'web/src/lib/seo/routeSeo.generated.ts',
      'web/src/shell/routing/routeTable.generated.tsx',
      'web/public/spa-routes.json',
    ],
    gated: true,
  },
  {
    id: 'seo-assets',
    npmScript: 'build-seo-assets',
    checkScript: 'check-seo-assets',
    entry: 'scripts/generators/build-seo-assets.mts',
    env: {},
    extraArgs: [],
    outputs: [
      'web/public/robots.txt',
      'web/public/sitemap.xml',
      'web/public/llms.txt',
      'web/public/llms-full.txt',
      'web/public/seo-route-shells.json',
      'web/public/seo-redirects.json',
      'web/src/content/_generated/publicProblemStatementMetadataShards/',
    ],
    gated: true,
  },
  {
    id: 'difficulty-calibration',
    npmScript: 'build-difficulty-calibration',
    checkScript: 'check-difficulty-calibration',
    entry: 'scripts/generators/build-difficulty-calibration.mts',
    env: {},
    extraArgs: [],
    outputs: [
      'web/src/content/_generated/difficultyCalibration.ts',
      'web/src/content/_generated/difficultyLevels.ts',
    ],
    gated: true,
  },
  {
    id: 'runner-cases',
    npmScript: 'generate-runner-cases',
    checkScript: 'check-runner-cases',
    entry: 'scripts/generators/generate-runner-cases.mts',
    env: {},
    extraArgs: [],
    // The canonical suite lives in the animations package, not here.
    outputs: ['packages/anim-animations/src/imported/runnerCases.generated.ts'],
    gated: true,
  },
  {
    id: 'hidden-cases',
    npmScript: 'generate-hidden-cases',
    checkScript: 'check-hidden-cases',
    entry: 'scripts/generators/generate-runner-cases.mts',
    env: {},
    // Same module, second artifact: `--hidden` selects the held-out suite. It is
    // written to the private checkout ($LINEARBITS_PRIVATE_ROOT/linear-bits/judge/);
    // without that checkout the check reports it unavailable and passes. The
    // hidden judge bundle build:judge derives from it is gitignored.
    extraArgs: ['--hidden'],
    outputs: ['../linear-private/linear-bits/judge/hidden-cases.json'],
    gated: true,
  },
  {
    id: 'judge-artifacts',
    npmScript: 'build:judge',
    checkScript: 'check:judge-artifacts',
    entry: 'server/judge/generateJudgeBundle.mts',
    extraArgs: [],
    outputs: [
      'web/server/judge/generated/judge-bundle.json',
      'web/server/judge/generated/judge-harness.mjs',
      'web/src/lib/run/judgeSupport.generated.ts',
    ],
    gated: true,
  },

  // --- Not run by check:generated. Each needs a GENERATED_WIRING_EXCEPTIONS reason. ---

  {
    id: 'runner-compat-attestation',
    // No npm script writes it: regenerating means re-running the pinned
    // toolchains off PATH, which is a documented local recipe, not a build step.
    npmScript: null,
    checkScript: 'check:runner-compat-attestation',
    entry: 'scripts/runnerCompatibilityAttestation.mts',
    env: {},
    runnerArgs: ['--options.deps.external=lucide-react'],
    extraArgs: [],
    // This module takes its flags without vite-node's `--` separator.
    argSeparator: '',
    outputs: [
      'web/server/judge/generated/runner-compatibility-attestation.json',
      // Written alongside the attestation by the exact gate's --write-attestation
      // (scripts/runnerVariantSupportGeneration.mts): the merged view plus the
      // header and RUNNER_VARIANT_SUPPORT_SHARD_COUNT hash shards runtime loads.
      'web/src/lib/run/runnerVariantSupport.generated.ts',
      'web/src/lib/run/runnerVariantSupport/',
    ],
    gated: false,
  },
  {
    // Character outlines for the memory-alphabet scenes, traced from the
    // committed cast art. Reads only in-repo files, so it is gated like the rest.
    id: 'memory-alphabet-character-clips',
    npmScript: 'build-memory-alphabet-character-clips',
    checkScript: 'check-memory-alphabet-character-clips',
    entry: 'scripts/generators/build-memory-alphabet-character-clips.mjs',
    env: {},
    extraArgs: [],
    outputs: ['web/src/surfaces/learning/learn/memory-alphabet/pegSceneCharacterClips.json'],
    gated: true,
  },
  {
    id: 'brand-icons',
    npmScript: 'build:brand-icons',
    checkScript: null,
    entry: 'scripts/generators/build-brand-icons.mjs',
    env: {},
    extraArgs: [],
    outputs: [
      'web/public/assets/favicon.png',
      'web/public/assets/favicon-192.png',
      'web/public/assets/apple-touch-icon.png',
      'web/public/apple-touch-icon.png',
      'web/public/assets/logo-icon.png',
      'web/public/assets/logo-icon-256.webp',
      'web/public/favicon.ico',
      'web/public/favicon.svg',
    ],
    gated: false,
  },
  {
    id: 'og-image',
    npmScript: 'build:og-image',
    checkScript: null,
    entry: 'scripts/generators/build-og-image.mjs',
    env: {},
    extraArgs: [],
    outputs: ['web/public/og-image.png'],
    gated: false,
  },
  {
    // WebP scene plates for the Memory alphabet studio, re-encoded through
    // sharp from PNG sources in ../linear-memory-language/catalog/designed (gitignored renders). --check compares the WebP bytes.
    id: 'memory-alphabet-scenes',
    npmScript: 'build-memory-alphabet-scenes',
    checkScript: 'check-memory-alphabet-scenes',
    entry: 'scripts/generators/build-memory-alphabet-scenes.mjs',
    env: {},
    extraArgs: [],
    outputs: [
      'web/src/surfaces/learning/learn/memory-alphabet/assets/scenes/',
      'web/src/surfaces/learning/learn/memory-alphabet/memoryAlphabetSceneAssets.generated.ts',
    ],
    gated: false,
  },
  {
    // Image-generation prompts for the alternate choice-dialog scenes. Both its
    // source manifest and its outputs live in ../linear-memory-language/catalog/designed.
    id: 'memory-alphabet-choice-prompts',
    npmScript: 'build-memory-alphabet-choice-prompts',
    checkScript: 'check-memory-alphabet-choice-prompts',
    entry: 'scripts/generators/build-memory-alphabet-choice-prompts.mts',
    env: {},
    extraArgs: [],
    outputs: ['../linear-memory-language/catalog/designed/memory-alphabet-choice-scenes/'],
    gated: false,
  },
  {
    // TypeScript declarations of the Pad API's Go wire structs. The entry is a
    // thin wrapper around `go run ./cmd/gen-api-types` in backend/, where the
    // list of generated structs lives (cmd/gen-api-types/spec.go).
    id: 'api-types',
    npmScript: 'build-api-types',
    checkScript: 'check-api-types',
    entry: 'scripts/generators/build-api-types.mjs',
    env: {},
    extraArgs: [],
    outputs: ['packages/shared/src/api/_generated/'],
    gated: true,
  },
];

/**
 * Why an artifact above is NOT gated by `check:generated`, keyed by id. An
 * entry here is a claim someone had to write down, so the reason can be argued
 * with; an entry with no matching artifact fails the gate, so this map can only
 * shrink. Do not add one to silence a generator that could simply be gated.
 */
export const GENERATED_WIRING_EXCEPTIONS = new Map([
  [
    'runner-compat-attestation',
    'Runs from the Makefile (check-runner-compat-attestation), not check:generated, ' +
      'so the target can also assert the attestation JSON is committed and unmodified ' +
      'with `git ls-files --error-unmatch` + `git diff --exit-code` — assertions an ' +
      'npm-only gate cannot make. Regenerating it needs the pinned runtimes off PATH.',
  ],
  [
    'brand-icons',
    'Rasterises PNG/WebP/ICO through sharp and has no --check mode. Re-encoded ' +
      'raster bytes are not stable across libvips versions, so a byte comparison ' +
      'would report drift on every machine that differs from the one that last ' +
      'rendered them. The SVG sources are the reviewed artefact.',
  ],
  [
    'og-image',
    'Same sharp rasterisation, same instability, no --check mode: public/og-image.svg ' +
      'is the authoring source and the PNG is re-rendered when it changes.',
  ],
  [
    'memory-alphabet-scenes',
    'Reads PNG sources from ../linear-memory-language/catalog/designed (gitignored renders, published on the catalog ' +
      'worker) and --check compares WebP bytes that sharp re-encodes — the same libvips ' +
      'instability that exempts brand-icons. Run `npm run check-memory-alphabet-scenes` by ' +
      'hand after authoring scenes; the committed WebPs and the generated module are the ' +
      'reviewed artefact.',
  ],
  [
    'memory-alphabet-choice-prompts',
    'Writes prompt markdown under ../linear-memory-language/catalog/designed/memory-alphabet-choice-scenes from ' +
      'catalog/designed/memory-alphabet/index.json. The prompts are reviewed with the ' +
      'workstation; check:generated does not byte-compare that tree.',
  ],
]);
