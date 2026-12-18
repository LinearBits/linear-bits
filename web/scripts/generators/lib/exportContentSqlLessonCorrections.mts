/**
 * Skill, historical lesson-block, notebook comic, exact lesson field, and
 * lesson-book reconciliation SQL for `export-content-sql.mts`.
 */
import { NOTEBOOK_LESSON_AUTHORING_CONTENT } from '@/surfaces/learning/learn/studio/notebook/notebookLessonAuthoringContent.testSupport';
import { jsonb, q, type ItemRow } from './exportContentSqlHelpers.mts';

const reviewedSkillCorrections: Record<string, readonly string[]> = {
  'imp-56-squares-of-a-sorted-array': ['binary-search', 'two-pointers'],
  'prep-design-amount-of-new-area-painted-each-day': ['design', 'array'],
  'prep-design-dot-product-of-two-sparse-vectors': ['design'],
  'prep-hash-maps-remove-duplicate-contacts': ['hash-maps', 'hash-map'],
  'prep-linked-lists-find-intersection-of-two-lists': ['linked-lists', 'linked-list'],
  'prep-linked-lists-merge-two-sorted-lists': ['linked-lists', 'linked-list'],
  'prep-math-is-strobogrammatic-number': ['math'],
  'prep-math-log-two': ['math'],
  'prep-math-next-greater-element-iii': ['math'],
  'prep-matrices-min-distance-of-meeting-point': ['matrices', 'grid'],
  'prep-stacks-queues-trapping-rain-water': ['stacks-queues', 'stack'],
  'prep-streams-io-reverse-content-of-file-in-place': ['streams-io', 'design'],
  'prep-strings-longest-palindromic-substring': ['strings', 'string'],
  'prep-strings-reverse-words': ['strings', 'string'],
  'prep-strings-reverse-words-in-a-string': ['strings', 'string'],
  'prep-strings-shortest-way-to-form-string': ['strings', 'string', 'greedy'],
  'prep-strings-swap-adjacent-in-lr-string': ['strings', 'string'],
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii': ['trees', 'tree', 'linked-list'],
};

const historicalLessonBlocksMd5: Record<string, readonly string[]> = {
  'arrays-fixed-window': [
    '323bbd8416b1e0b8a891f6903c4b00a2',
    '35bac2372df5e714960a404bf3c58b4b',
    '55dc88a34ddec96aeade7b83b0b91a1d',
  ],
  'arrays-sliding-window-invariant': [
    '64aa24f88fbe242d927c5a20ca837a95',
    '7479e7df7c174329a526d8e55c3231a3',
    'a3d3e66cbbad19851d5a1a9531306888',
    'b23c79f84004ba115eacaca6f0286aa0',
  ],
  'arrays-sorting-invariants': [
    '4159deac8857bac60307b941bdde87e5',
    'c7e406785360821ce7bbb01317c055f1',
  ],
  'arrays-two-pointer-sorted': [
    '19ef016bb199a1495de99872eb3784dd',
    '20d9b660e634c1e8d76d664373289156',
    '42e431547fd8f0c345fd1f1cae4489ef',
    'efeddeaa17f7d5a5964fc90939332ce5',
    'f9db4a75b9d98ae3d0c3bb2c446e4050',
  ],
  'backtracking-choose-explore-unchoose': ['55a5f99a683eeb3b719538493d2f0c96'],
  'backtracking-pruning': ['90078e6952292a84d4e2339846332802'],
  'backtracking-recursion-tree': [
    '18d280dc8ce7a7b253e03b2f367ce67e',
    '6ec9f715bb2123d763da988a03c71b56',
    '70f78c94ae85722085cae8d8ebf7061e',
    'b8ac6e141d3907819c81e55817cfcf0b',
  ],
  'binary-search-boundaries-without-off-by-one': [
    '328d651dfb44f940c2b8d16af9e1aaa3',
    '5956a09d428929087b9f75e65ed4bfde',
    '6309f34e3242b44b3a8b4eec8435bc96',
    'c73e79280d986b5100ec44bd0b5136e8',
  ],
  'binary-search-monotonic-predicate': [
    '1ac25898a7049942d6a8fb067f834562',
    'a4ff92b1dd6bb1ebf3648847814043a6',
  ],
  'binary-search-on-the-answer': [
    '10168626f1058327f20c7bf59761c4bd',
    '6c979483d6de67f8a06963da96acf72e',
    '8e13b5037d2a6f109da029d4806aa0ab',
    '997db36f7bd1f428b0f85b9f2bcb1047',
    '99af899e7aadec34d6b25c292b30710c',
  ],
  'database-ranking-within-groups': [
    '1aac89d446a25394af63918644232394',
    '8027969fad92e760ce53a66e5d0cb0c4',
  ],
  'design-cache-invalidation': ['8c70f9354995121a1f8afa226efd9436'],
  'design-capacity-estimates': ['84781bc1f04a1b25177fc60c16e65b15'],
  'design-consistent-hashing': ['29a3822e902f4c956b65b824b5f3460e'],
  'design-constant-time-state': ['49d9b3bb2e4a9feeba5b7e660e887a9a'],
  'design-rate-limiters': ['38a98370bc670f4d1c9120b285c915ec'],
  'design-replication-quorums': ['393b864ac67c9e38734961b24a03da7e'],
  'design-token-buckets': ['6a8401a216c7e1af98857b87983f5198'],
  'dp-1d-tables': [
    '47e323c7c29e87d91ac2da265414ca6f',
    '591e640b637e38d91bc22f8a3ff74d78',
    'b0340dc25f7dc534291cc44f16dcb6fb',
    'd145f92ac1a6df251d3793a3610aff5f',
  ],
  'dp-2d-reconstruction': ['0731e381964393970110849becb780a3', '2b8543a2d9f931bad496db24a6a21e7c'],
  'dp-overlapping-subproblems': [
    '7f7ec5248c8480cf14adc0cf0652fe76',
    'b4b1ad204da9f1ae143e73a18c77f966',
    'c3096ce02964447976bef1efb16c4236',
    'f0e8757d67b1e0764f563cab427d86b9',
  ],
  'graphs-bfs-vs-dfs': [
    '4f7ec6f3d4dd0ffe29a8b2671088e07f',
    'a6d74781f04d2f92340688644da94bea',
    'b71f455536da671f260fe68539d68eed',
    'e35b214ca7893aa138f90ea62a7ea764',
  ],
  'graphs-cycles-topo': [
    '0a6a8b7e02a3b642b95fd18385135888',
    '43b097be4a434840d08084bbb2c50eb1',
    '8d9bd435dce96364601a417505b2c729',
    'a214d172a1f97dbbb8bd2966a4324670',
    'a5ee6b237d23e79997740bfd67546e00',
  ],
  'graphs-modeling': ['dbf36517cb0d2f23fc94fee0843c1112', 'e69aabf30543aa1569a7663eb66d074d'],
  'graphs-weighted-paths-and-trees': [
    '113db8d2659461a616f55c4cf6d857b1',
    '17cbd5a6aab3731f3d25734de708ad66',
    '7de8b9e9c8c0fb63abe0fa8e4aa1cc45',
    '7f48c043d258f3c42c8e12fa6842486b',
  ],
  'greedy-exchange-argument': [
    '290e684ea2e2e57bb078bb540778a23b',
    '7a62f1b6c11a352e55c74181a2242ff2',
    '9322041e8441cb87ee32997679bb1fb1',
    'dd1f5eca951522ed6c0aa1a7b5242abb',
  ],
  'greedy-interval-scheduling': [
    '255280198adc678822eddd0b9bb1ea57',
    '40bff6793ce40a4b0612f5afa82be3c1',
    'b3e4ce17fd690a27b27a0fe862e73385',
  ],
  'greedy-scheduling-wrong-heuristics': [
    '27c3a8a74f15c37340cd0228e95b75c9',
    'c49b347d30c9bdfc028d372fda608d29',
  ],
  'hash-maps-frequency-table': [
    '2f3ae5659c36392be56c8c0289ae3d47',
    'ba8b894493e487ef847f1da100fa030e',
  ],
  'heaps-invariant-sift': ['34ea193e1594d287a2bff477909e833a', 'eba8b707802550ac897a716d5213a08f'],
  'heaps-priority-queue-top-k': [
    '56c6d7467d1bcfa697e0ae122ed02e7c',
    '5d84facffc2ab119026062db18fa5cd0',
  ],
  'heaps-streaming-median': [
    '10d28ca9df608c5817bc99b689145af3',
    'f06c249674773db18fb42afaed8212c8',
  ],
  'intervals-sort-merge': ['36f54c7b3bb89611646da0f1ba2ebc9d', '65d90625b3f959e200cbe4c2093aab91'],
  'linked-lists-cycle-detection': [
    '3e344f7f03e573959f5142785a6479d9',
    '9166bbdb4b4f063e3a4f3b9d8bc3757c',
    'bec15067ca04e175b5e20342c196301f',
  ],
  'linked-lists-find-middle': [
    '907049030eec25c700a5bd00f78c218d',
    'd451cfa4c238265da3205d6329a1e35e',
    'dc80bfdbddf2bed453084a68263a3094',
    'ecd0eb347427c64862cf94435274bd3a',
  ],
  'linked-lists-save-next-first': [
    'bb3037ffa51a0b75995504af5ca60bce',
    'c3e9fdc68eaaa6b2947946f9b02d6b69',
  ],
  'math-binary-exponentiation': [
    '0575f2d17e6d6c5f931e989f29ca3e63',
    '37a2896544db035f9e41f71175af4e20',
    'adaf25f0b27951b21a2ed62f9b31612e',
  ],
  'matrices-staircase-elimination': [
    '459919a538d272dcbec731941f6e12ee',
    '80b4d7f303e0db3079761058c3d1833c',
  ],
  'pattern-2-coloring': ['7527f2aef07bdc4673d711d30df60998', 'e99102840bb111f329ca3f4ea5689a08'],
  'pattern-backtracking': ['2596a986a349614cda7779f32043746f', 'd957e4dce0e73a546e26532a5587f58a'],
  'pattern-bfs': ['c4973d4a81139471cf4ed62abbe1fb46', 'd496e041144384795f15b6e4f2b41fad'],
  'pattern-binary-search': ['22a09a5ee7e3aa157e1ae0fb9e2fa9a2', '613e5a4204a861872cb3742bbeddf561'],
  'pattern-bit-manipulation': [
    'c18a9510b9dd58c289b5c1e510ad1a91',
    'fec36c5e1831bb7c43f63d87f2611d0e',
  ],
  'pattern-cycle-detection': [
    '22063b44b6e354fcc6320bfc5e7c70ff',
    '5f7f022e00586db9619a60bfd6beef0c',
  ],
  'pattern-dfs': ['6efe6ae96391947ad1c8b78b3c04c4bf', '877cd33fa00b41bac14c8bacdee68897'],
  'pattern-dijkstra': [
    '2bfeb075be4666e00711ec50de679893',
    '997e1e05823913d9f41c9f61b5e6da45',
    'a5e880f1362a18252053cafb438571d4',
  ],
  'pattern-divide-and-conquer': [
    'a1df6f1ee4cad9719af3698eb8a52934',
    'de9c7a22fbfe16389801be89b27d96c6',
  ],
  'pattern-dp': [
    '224a5d1960d1efe78da61ed0d1e1994c',
    'ea62026f3a85703e3b5bd3012a67add7',
    'f62f6102fa6555100aa66da095f96500',
  ],
  'pattern-greedy': ['9831b08e98886a6271e4bd5f584ed327', 'b61caad958d4c806d16ee1e33782fc06'],
  'pattern-hash-map': ['0215322b3ab923e98483eafb98398eea', '0412d5fed7e92d94cc8a381807e66f9c'],
  'pattern-heap-top-k': [
    '314c344263dcd2d148c0f107ee218056',
    '43621557e3714704b55e1e0823555e9d',
    'b4dd4d40a06058c4dbe3c152c46ddf06',
  ],
  'pattern-intervals': ['04073d232b8c668eb2fcc19fe8dce902', '861724c4833fc1affa9bcd85e18a071e'],
  'pattern-linked-list-reversal': [
    '94e8f9a8d78dc6c58901b2e77d9c01b6',
    'c72448c9747334a6ee5f8bd8acce7b90',
  ],
  'pattern-monotonic-stack': [
    '6088cdd1ca3acffe66327db1935c3075',
    'da6aa8ededbaa08c12fccac02686be8d',
  ],
  'pattern-mst': ['1a0c3984b2f6e6667ca77d47094d207a', '5645ec091b2e46cadefed38826b14771'],
  'pattern-prefix-sum': ['4417ec7fce5630439930c586f08b419f', '712e620647509645efa2db7d31c1ccfb'],
  'pattern-sliding-window': [
    '37bc4cdf12f705c900f5f7d401824d9f',
    '51ceae7d3a636dd0b61f5f7286a39ecc',
    'a66c2edd748f635383566de2a0c32c08',
    'b0abf6309dd6833cfd96533ce4291ab3',
  ],
  'pattern-sorting': ['893b03e473ff29fcf62ec91b3af87e2b', 'ba29f11ec30df02ecd3d846e7d210017'],
  'pattern-topological-sort': [
    '503a5035f5929b1066593ae93f4878e7',
    '7f4f6ed06c68faecdd8e5d6b820e2f3e',
  ],
  'pattern-trie': ['3ffa3b2fa51dc2e829d2c8c9aaaf3629', 'c5a9da12a20b2f84bfb63ff6c3e1d927'],
  'pattern-two-pointers': ['37448b8e7e3da43b793f766a52152fce', 'e26fb828254f2dedf8d87325b2b4708a'],
  'pattern-union-find': ['10ded5155a42b8377b446ac41addf36c', 'ecce87564741caed0661c8221e6f3635'],
  'pointer-memory-level-one': [
    '328eb6c2d8ffb9b7df9e8f1a11fb8020',
    'b623924b9135f24319f8a504c22cf049',
  ],
  'pointer-memory-level-three': [
    '72a54cc1e0e70ab6f5c59053168d2855',
    'fa9585bf8235e6d571006d13009f2bf1',
  ],
  'pointer-memory-level-two': [
    '496cfb8e8c96c0d3f6447f998c08300e',
    'd329a790d0956bb279f5014550e81b3a',
  ],
  'pointer-memory-switching-paths': [
    '9d5c05abbd6bb9a5a805e63fd74a35f9',
    'da8768794e2e25dcec19ef1037b53f2e',
  ],
  'prefix-sum-running-history': [
    '779893e3d81484b5450a55ac7c4ba9ab',
    'ca9ef975b3c412ab4fa086bf44a37f58',
    'cb19e0ed889325d14959afc4a2180a28',
  ],
  'sliding-window-expand-contract': [
    '47f7375426e709bddb75b74c491c09bf',
    'd2bc76b365bda60ef88fb771a00ccd8f',
  ],
  'sorting-sort-scan-deduplicate': [
    '07a005270b3404926aaf25b249d3232f',
    'b7049961c2164525cfc652fdbba22603',
  ],
  'stacks-queues-lifo-invariants': [
    '2ba0293da8eba90278426ec26dbfe054',
    '6e9e69ee567b393dada12e866de0aa51',
    'e6c546467a769c13deca99b8c6fb948a',
  ],
  'streams-io-lazy-iteration': [
    '86f61cd180a6d4d68d2763c34b942af9',
    'd1dba38c4b3738831b8013ffa2e6c0e8',
  ],
  'strings-two-pointer-invariant': [
    '01ef99171d19540c6ea4bb757d577318',
    '86d6829cab5ab268912b2a450ac0a1d2',
  ],
  'trees-four-traversals': [
    '19690df6a99e537d108e8104a33e8f05',
    '49d1b9e35e15fc0ae9e4075eda281c40',
    '870a86c6d76865d698ad4b27bab4c69d',
    '9743948b368419ab0dad1088289ce5d5',
  ],
  'trees-recursion-subtree': [
    '528330f23c6d8dc50ef9871c1f509121',
    '9d888882dacaf5140de24b6cc1b593bd',
    'ab805a5c27fd92f94415d9c04e20ddaf',
  ],
  'trees-trie-tree-of-characters': [
    '43fcbd30c03e61c529f6f33b9dce95a5',
    'c188acd03c41e11a64615f56ac8af8f4',
  ],
  'tries-prefix-paths': ['00db23e80acddca1b2bd3d1c11dd3123', '2f739af2fbba3ed644c5a3be829976e5'],
};

const oldSlidingWindowComic = {
  title: 'The greedy window',
  panels: [
    {
      speaker: 'a',
      mood: 'smug',
      code: 'sum += nums[right]',
      output: 'window=[2 1 5 1] sum=9',
      bubble: 'Grow only! Bigger window, bigger best — the limit can wait until the end.',
    },
    {
      speaker: 'b',
      mood: 'worried',
      code: 'best = right - left + 1',
      output: 'best=6 (sum=14, limit=7)',
      bubble: 'My champion window is illegal — I never evicted when sum blew past 7!',
    },
  ],
};

const oldNotebookComicCorrections = [
  {
    itemId: 'pattern-bit-manipulation',
    previous: {
      title: 'The midpoint wrap',
      panels: [
        {
          speaker: 'a',
          mood: 'smug',
          code: 'mid := (lo + hi) / 2',
          output: 'mid=5',
          bubble: 'Average of two indexes — sixth-grade math, nothing can go wrong!',
        },
        {
          speaker: 'b',
          mood: 'worried',
          code: 'lo, hi = 2, math.MaxInt',
          output: 'mid=-4611686018427387903',
          bubble: 'lo+hi wrapped negative! lo + (hi-lo)/2 never overflows.',
        },
      ],
    },
  },
  {
    itemId: 'pattern-union-find',
    previous: {
      title: 'The tall-tree trap',
      panels: [
        {
          speaker: 'a',
          mood: 'smug',
          code: 'parent[find(b)] = find(a)',
          output: 'merged!',
          bubble: 'Skipped the size check — union still merges fine without it!',
        },
        {
          speaker: 'b',
          mood: 'worried',
          code: 'find(n - 1)',
          output: '999999 parent hops later…',
          bubble: 'Every union hung the big tree under the small one — find is O(n) now!',
        },
      ],
    },
  },
  {
    itemId: 'pattern-dijkstra',
    previous: {
      title: 'The negative edge',
      panels: [
        {
          speaker: 'a',
          mood: 'smug',
          code: 'addEdge(2, 3, -5)',
          output: 'dist[3] = 4',
          bubble: 'Dijkstra is greedy and fast — one little negative edge cannot hurt!',
        },
        {
          speaker: 'b',
          mood: 'worried',
          code: 'bellmanFord(g, 0)',
          output: 'dist[3] = -1',
          bubble: 'Node 3 settled before the -5 edge was seen — Dijkstra never rechecks!',
        },
      ],
    },
  },
] as const;

export function emitLessonAndSkillReconciliationSql(
  L: string[],
  itemRows: readonly ItemRow[],
): void {
  const twoPointerArrayItems = itemRows
    .filter((item) => item.id.startsWith('prep-arrays-') && item.skillIds?.includes('two-pointers'))
    .map((item) => item.id);
  if (twoPointerArrayItems.length) {
    L.push(`update public.items as items
set skill_ids = array_append(items.skill_ids, 'two-pointers')
where items.id in (${twoPointerArrayItems.map(q).join(', ')})
  and items.kind = 'problem'
  and items.skill_ids = array['arrays', 'array']::text[];`);
  }

  for (const [id, priorSkills] of Object.entries(reviewedSkillCorrections)) {
    const item = itemRows.find((row) => row.id === id);
    if (!item) throw new Error(`Missing reviewed skill correction item: ${id}`);
    const addedSkills = (item.skillIds ?? []).filter((skill) => !priorSkills.includes(skill));
    if (!addedSkills.length) throw new Error(`No reviewed skills added for ${id}`);
    L.push(`update public.items as items
set skill_ids = items.skill_ids || array[${addedSkills.map(q).join(', ')}]::text[]
where items.id = ${q(id)}
  and items.kind = 'problem'
  and items.skill_ids = array[${priorSkills.map(q).join(', ')}]::text[];`);
  }

  const historicalLessonBlockRows = Object.entries(historicalLessonBlocksMd5).flatMap(
    ([id, digests]) => {
      const body = itemRows.find((row) => row.id === id)?.lessonBody;
      if (!body || typeof body !== 'object' || !('blocks' in body) || !Array.isArray(body.blocks)) {
        return [];
      }
      return [{ id, digests, blocks: body.blocks }];
    },
  );
  if (historicalLessonBlockRows.length) {
    L.push('with historical_lesson_blocks(item_id, prior_md5s, next_blocks) as (values');
    historicalLessonBlockRows.forEach((row, index) => {
      L.push(
        `  (${q(row.id)}, array[${row.digests.map(q).join(', ')}]::text[], ${jsonb(row.blocks)})${index === historicalLessonBlockRows.length - 1 ? '' : ','}`,
      );
    });
    L.push(`) update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{blocks}', historical_lesson_blocks.next_blocks, true),
    updated_at = now()
from historical_lesson_blocks
where items.id = historical_lesson_blocks.item_id
  and items.kind = 'reading'
  and jsonb_typeof(items.lesson_body) = 'object'
  and md5((items.lesson_body->'blocks')::text) = any(historical_lesson_blocks.prior_md5s);`);
    L.push('');
  }

  const notebookComicRows = itemRows.flatMap((item) => {
    const comic = NOTEBOOK_LESSON_AUTHORING_CONTENT[item.id]?.comic;
    if (!comic || item.kind !== 'reading') return [];
    const body = item.lessonBody;
    const blocks = body && typeof body === 'object' && 'blocks' in body ? body.blocks : undefined;
    if (!Array.isArray(blocks)) throw new Error(`Notebook comic has no lesson body: ${item.id}`);
    const warnings = blocks.filter((block) => block?.kind === 'callout' && block.tone === 'warn');
    if (warnings.length !== 1) {
      throw new Error(`Notebook comic requires one warning callout: ${item.id}`);
    }
    return [{ id: item.id, warning: warnings[0], comic }];
  });
  if (notebookComicRows.length) {
    L.push('with authored_notebook_comics(item_id, source_warning, comic) as (values');
    notebookComicRows.forEach((row, index) => {
      L.push(
        `  (${q(row.id)}, ${jsonb(row.warning)}, ${jsonb(row.comic)})${index === notebookComicRows.length - 1 ? '' : ','}`,
      );
    });
    L.push(`) update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{notebookComic}', authored_notebook_comics.comic, true),
    updated_at = now()
from authored_notebook_comics
where items.id = authored_notebook_comics.item_id
  and items.kind = 'reading'
  and jsonb_typeof(items.lesson_body) = 'object'
  and (
    select coalesce(jsonb_agg(block), '[]'::jsonb)
    from jsonb_array_elements(
      case
        when jsonb_typeof(items.lesson_body->'blocks') = 'array'
          then items.lesson_body->'blocks'
        else '[]'::jsonb
      end
    ) as block
    where block->>'kind' = 'callout' and block->>'tone' = 'warn'
  ) = jsonb_build_array(authored_notebook_comics.source_warning)
  and not (items.lesson_body ? 'notebookComic');`);
    L.push('');
  }

  function authoredLessonField(itemId: string, path: readonly (string | number)[]): string {
    let value: unknown = itemRows.find((item) => item.id === itemId)?.lessonBody;
    for (const part of path) {
      if (!value || typeof value !== 'object') {
        throw new Error(`Missing authored lesson field: ${itemId} ${path.join('.')}`);
      }
      value = (value as Record<string, unknown>)[String(part)];
    }
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`Missing authored lesson field: ${itemId} ${path.join('.')}`);
    }
    return value;
  }

  const slidingWindowComic = NOTEBOOK_LESSON_AUTHORING_CONTENT['pattern-sliding-window']?.comic;
  if (!slidingWindowComic) {
    throw new Error('Sliding-window lesson correction is missing its authored content');
  }
  const oldBinaryBoundaryCode = authoredLessonField('binary-search-boundaries-without-off-by-one', [
    'blocks',
    4,
    'code',
  ])
    .replace(
      '// boundary, including len(a), stays in [lo, hi]',
      '// invariant: answer is in [lo, hi)',
    )
    .replace('// lo <= mid < hi for slice indices', '// lo <= mid < hi, no overflow')
    .replace(
      '// first index with a[i] >= target, or len(a)',
      '// lo == hi: first index with a[i] >= target',
    );
  const firstTrueCode = authoredLessonField('binary-search-monotonic-predicate', [
    'blocks',
    4,
    'code',
  ]);
  const oldFirstTrueCode = firstTrueCode.replace(
    '// Requires 0 <= lo <= hi so midpoint arithmetic stays in range.\n',
    '',
  );
  if (oldFirstTrueCode === firstTrueCode) {
    throw new Error('Missing firstTrue precondition in authored lesson');
  }

  const exactLessonFieldCorrections = [
    {
      itemId: 'pattern-sliding-window',
      path: ['blocks', 1, 'text'],
      previous:
        'Whenever you measure the answer the window is valid — expand freely, but shrink from the left until the constraint holds before `best` is allowed to look.',
      guardPath: ['blocks', 1, 'title'],
      guardValue: 'The invariant',
    },
    {
      itemId: 'arrays-two-pointer-sorted',
      path: ['blocks', 6, 'items', 0],
      previous:
        '**Converging** — pointers start at opposite ends and move toward each other. Needs sorted (or otherwise ordered) data: pair sums, palindrome checks, container-with-most-water.',
      guardPath: ['blocks', 6, 'kind'],
      guardValue: 'list',
    },
    {
      itemId: 'arrays-sliding-window-invariant',
      path: ['blocks', 5, 'text'],
      previous:
        'The shrink condition decides the problem you are solving. Shrink _while invalid_ to find the **longest** valid window; shrink _while still valid_ to find the **shortest** one. Getting this backwards is the classic sliding-window bug.',
      guardPath: ['blocks', 5, 'title'],
      guardValue: 'Which direction do you shrink?',
    },
    {
      itemId: 'arrays-sliding-window-invariant',
      path: ['blocks', 7, 'items', 1],
      previous:
        '**Shortest / smallest** — grow until _P_ first holds, then shrink as far as it still holds, measuring each step.',
      guardPath: ['blocks', 7, 'kind'],
      guardValue: 'list',
    },
    {
      itemId: 'arrays-sliding-window-invariant',
      path: ['blocks', 8, 'points', 2],
      previous:
        'Shrink-while-invalid finds the longest window; shrink-while-valid finds the shortest.',
      guardPath: ['blocks', 8, 'kind'],
      guardValue: 'keyPoints',
    },
    {
      itemId: 'binary-search-boundaries-without-off-by-one',
      path: ['summary'],
      previous: 'One loop invariant kills every off-by-one: the answer always lives in [lo, hi).',
      guardPath: ['kind'],
      guardValue: 'lesson',
    },
    {
      itemId: 'binary-search-boundaries-without-off-by-one',
      path: ['blocks', 2, 'text'],
      previous:
        'Use `[lo, hi)` — `lo` included, `hi` excluded. Start with `lo, hi := 0, len(a)`. The invariant you protect on every iteration: _the answer is somewhere in `[lo, hi)`_. When `lo == hi` the window is empty, the loop ends, and `lo` **is** the answer.',
      guardPath: ['blocks', 2, 'kind'],
      guardValue: 'prose',
    },
    {
      itemId: 'binary-search-boundaries-without-off-by-one',
      path: ['blocks', 3, 'items', 0],
      previous: '**`mid := lo + (hi-lo)/2`** — biased low, so `lo <= mid < hi`; never overflows.',
      guardPath: ['blocks', 3, 'kind'],
      guardValue: 'list',
    },
    {
      itemId: 'binary-search-boundaries-without-off-by-one',
      path: ['blocks', 3, 'items', 2],
      previous: '**Answer could be `mid`?** move `hi = mid` (keep `mid`, `hi` is excluded anyway).',
      guardPath: ['blocks', 3, 'kind'],
      guardValue: 'list',
    },
    {
      itemId: 'binary-search-boundaries-without-off-by-one',
      path: ['blocks', 4, 'code'],
      previous: oldBinaryBoundaryCode,
      guardPath: ['blocks', 4, 'kind'],
      guardValue: 'code',
    },
    {
      itemId: 'binary-search-boundaries-without-off-by-one',
      path: ['blocks', 9, 'points', 0],
      previous: 'Commit to `[lo, hi)` and state the invariant "answer is in `[lo, hi)`" out loud.',
      guardPath: ['blocks', 9, 'kind'],
      guardValue: 'keyPoints',
    },
    {
      itemId: 'binary-search-boundaries-without-off-by-one',
      path: ['blocks', 9, 'points', 1],
      previous:
        '`mid = lo + (hi-lo)/2` is biased low and overflow-safe; pair it with `lo = mid+1` / `hi = mid`.',
      guardPath: ['blocks', 9, 'kind'],
      guardValue: 'keyPoints',
    },
    {
      itemId: 'binary-search-monotonic-predicate',
      path: ['summary'],
      previous: 'Any question that flips from no to yes exactly once can be binary searched.',
      guardPath: ['kind'],
      guardValue: 'lesson',
    },
    {
      itemId: 'binary-search-monotonic-predicate',
      path: ['blocks', 0, 'text'],
      previous:
        'Most people learn binary search as "find a number in a sorted array." That is the smallest, least interesting case. The real idea: if you can ask a **yes/no question** whose answer flips from _no_ to _yes_ exactly once as you scan an ordered domain, you can find that flip point in `O(log n)` questions.',
      guardPath: ['blocks', 0, 'kind'],
      guardValue: 'prose',
    },
    {
      itemId: 'binary-search-monotonic-predicate',
      path: ['blocks', 2, 'text'],
      previous:
        'Call the question `pred(x)`. The one requirement is **monotonicity**: once `pred` becomes true it stays true. So the domain looks like `false false false | true true true`, and your whole job is to find the boundary — the **first** `x` where `pred(x)` is true.',
      guardPath: ['blocks', 2, 'kind'],
      guardValue: 'prose',
    },
    {
      itemId: 'binary-search-monotonic-predicate',
      path: ['blocks', 3, 'title'],
      previous: 'The only precondition',
      guardPath: ['blocks', 3, 'kind'],
      guardValue: 'callout',
    },
    {
      itemId: 'binary-search-monotonic-predicate',
      path: ['blocks', 3, 'text'],
      previous:
        'Binary search needs a monotonic predicate, not a sorted array. Sortedness is just the most common way to hand you monotonicity for free.',
      guardPath: ['blocks', 3, 'kind'],
      guardValue: 'callout',
    },
    {
      itemId: 'binary-search-monotonic-predicate',
      path: ['blocks', 4, 'code'],
      previous: oldFirstTrueCode,
      guardPath: ['blocks', 4, 'kind'],
      guardValue: 'code',
    },
    {
      itemId: 'binary-search-monotonic-predicate',
      path: ['blocks', 8, 'points', 2],
      // The authored lesson gained a warning callout before its key points.
      authoredPath: ['blocks', 9, 'points', 2],
      previous: 'Write the boundary finder once; every problem becomes "what is my `pred`?".',
      guardPath: ['blocks', 8, 'kind'],
      guardValue: 'keyPoints',
    },
  ] as const;

  for (const correction of exactLessonFieldCorrections) {
    const path = `{${correction.path.join(',')}}`;
    const guardPath = `{${correction.guardPath.join(',')}}`;
    L.push(`update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '${path}', ${jsonb(authoredLessonField(correction.itemId, 'authoredPath' in correction ? correction.authoredPath : correction.path))}, false),
    updated_at = now()
where items.id = ${q(correction.itemId)}
  and items.kind = 'reading'
  and items.lesson_body #>> '${guardPath}' = ${q(correction.guardValue)}
  and items.lesson_body #>> '${path}' = ${q(correction.previous)};`);
    L.push('');
  }
  for (const correction of [
    {
      itemId: 'binary-search-boundaries-without-off-by-one',
      previous: 'One loop invariant kills every off-by-one: the answer always lives in [lo, hi).',
    },
    {
      itemId: 'binary-search-monotonic-predicate',
      previous: 'Any question that flips from no to yes exactly once can be binary searched.',
    },
  ]) {
    L.push(
      [
        'update public.items as items',
        'set summary = ' + q(authoredLessonField(correction.itemId, ['summary'])) + ',',
        '    updated_at = now()',
        'where items.id = ' + q(correction.itemId),
        "  and items.kind = 'reading'",
        '  and items.summary = ' + q(correction.previous) + ';',
      ].join('\n'),
    );
    L.push('');
  }

  L.push(`update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{notebookComic}', ${jsonb(slidingWindowComic)}, false),
    updated_at = now()
where items.id = 'pattern-sliding-window'
  and items.kind = 'reading'
  and items.lesson_body->'notebookComic' = ${jsonb(oldSlidingWindowComic)};`);
  L.push('');

  for (const correction of oldNotebookComicCorrections) {
    const nextComic = NOTEBOOK_LESSON_AUTHORING_CONTENT[correction.itemId]?.comic;
    if (!nextComic) throw new Error(`Notebook comic correction is missing: ${correction.itemId}`);
    L.push(`update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{notebookComic}', ${jsonb(nextComic)}, false),
    updated_at = now()
where items.id = ${q(correction.itemId)}
  and items.kind = 'reading'
  and items.lesson_body->'notebookComic' = ${jsonb(correction.previous)};`);
    L.push('');
  }

  const notebookContentRows = itemRows.flatMap((item) => {
    const body = item.lessonBody;
    if (!body || typeof body !== 'object' || !('notebookContent' in body)) return [];
    if (!('blocks' in body) || !Array.isArray(body.blocks)) {
      throw new Error(`Notebook content has no lesson blocks: ${item.id}`);
    }
    return [{ id: item.id, blocks: body.blocks, content: body.notebookContent }];
  });
  if (notebookContentRows.length) {
    L.push('with authored_notebook_content(item_id, source_blocks, content) as (values');
    notebookContentRows.forEach((row, index) => {
      L.push(
        `  (${q(row.id)}, ${jsonb(row.blocks)}, ${jsonb(row.content)})${index === notebookContentRows.length - 1 ? '' : ','}`,
      );
    });
    L.push(`) update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{notebookContent}', authored_notebook_content.content, true),
    updated_at = now()
from authored_notebook_content
where items.id = authored_notebook_content.item_id
  and items.kind = 'reading'
  and jsonb_typeof(items.lesson_body) = 'object'
  and items.lesson_body->'blocks' = authored_notebook_content.source_blocks
  and not (items.lesson_body ? 'notebookContent');`);
    L.push('');
  }

  const lessonBookRows = itemRows.flatMap((item) => {
    const body = item.lessonBody;
    if (!body || typeof body !== 'object' || !('lessonBook' in body)) return [];
    if (!('blocks' in body) || !Array.isArray(body.blocks)) {
      throw new Error(`Lesson book has no lesson blocks: ${item.id}`);
    }
    return [{ id: item.id, blocks: body.blocks, book: body.lessonBook }];
  });
  if (lessonBookRows.length) {
    L.push('with authored_lesson_book(item_id, source_blocks, book) as (values');
    lessonBookRows.forEach((row, index) => {
      L.push(
        `  (${q(row.id)}, ${jsonb(row.blocks)}, ${jsonb(row.book)})${index === lessonBookRows.length - 1 ? '' : ','}`,
      );
    });
    L.push(`) update public.items as items
set lesson_body = jsonb_set(items.lesson_body, '{lessonBook}', authored_lesson_book.book, true),
    updated_at = now()
from authored_lesson_book
where items.id = authored_lesson_book.item_id
  and items.kind = 'reading'
  and jsonb_typeof(items.lesson_body) = 'object'
  and items.lesson_body->'blocks' = authored_lesson_book.source_blocks
  and items.lesson_body->'lessonBook' is distinct from authored_lesson_book.book;`);
    L.push('');
  }
}
