import type { SimulatorSpec } from './simulatorStackTypes';

export const SIMULATOR_STACK_PART_3: readonly SimulatorSpec[] = [
  {
    id: 'ai-winter-expectation-gap',
    title: 'AI Winter Promise vs. Compute/Data Capacity Simulator',
    shortTitle: 'AI Winter Dynamics',
    subtitle:
      'Model how funding winters trigger when public expectations outrun compute throughput and rule-maintenance cost.',
    category: 'AI History & Neural Nets',
    seriesId: 'machines-that-learned',
    articleSlug: 'two-winters',
    articleTitle: 'Two Winters',
    stopNumber: 4,
    engine: 'decay-retrieval-curve',
    formula: 'WinterRisk = max(0, PromiseCurve(t) − DeliveredCapability(Compute, Rules))',
    decisionRule:
      'When brittle hand-built rules hit combinatorial explosion, gap between promise and delivery collapses funding.',
    takeaway:
      'Both AI winters were driven by a gap between sweeping institutional promises and narrow compute/representation ceilings.',
    params: [
      {
        key: 'days',
        label: 'Years into Cycle',
        min: 1,
        max: 15,
        step: 1,
        defaultValue: 8,
        unit: 'yr',
      },
      {
        key: 'cueStrength',
        label: 'Compute & Data Scale',
        min: 0.5,
        max: 5.0,
        step: 0.5,
        defaultValue: 1.5,
      },
      {
        key: 'interference',
        label: 'Hype / Brittle Rule Debt',
        min: 1,
        max: 10,
        step: 1,
        defaultValue: 8,
      },
    ],
    presets: [
      {
        id: '1973-1987-winter',
        label: '1973 / 1987 Winter Freeze',
        description: 'High hype and brittle rules meet low compute capacity.',
        values: { days: 9, cueStrength: 1.0, interference: 9 },
      },
      {
        id: 'scaled-foundation',
        label: 'Matched Compute & Empirical Eval',
        description: 'Capability tracks claims without brittle manual rule maintenance.',
        values: { days: 9, cueStrength: 4.5, interference: 2 },
      },
    ],
  },
  {
    id: 'backprop-chain-rule',
    title: 'Backpropagation Chain-Rule Credit Assignment Explorer',
    shortTitle: 'Backprop Chain Rule',
    subtitle:
      'Propagate output error δ_L backward through hidden layers via ∂L/∂wᵢ = (∂L/∂y)·(∂y/∂h)·(∂h/∂wᵢ).',
    category: 'AI History & Neural Nets',
    seriesId: 'machines-that-learned',
    articleSlug: 'who-is-to-blame',
    articleTitle: 'Who Is to Blame',
    stopNumber: 3,
    engine: 'neural-network-lab',
    formula: '∂L/∂w₁ = (ŷ − y) · σ′(z₂) · w₂ · σ′(z₁) · x',
    decisionRule:
      'Each hidden weight receives error proportional to the downstream weight w₂ and local slope σ′(z).',
    takeaway:
      'Backpropagation solves hidden-layer credit assignment by chaining local derivatives backward from the loss.',
    params: [
      { key: 'w1', label: 'Hidden Weight w₁', min: -2.0, max: 2.5, step: 0.25, defaultValue: 1.25 },
      { key: 'w2', label: 'Output Weight w₂', min: -2.0, max: 2.5, step: 0.25, defaultValue: 1.75 },
      {
        key: 'theta',
        label: 'Target Output (y)',
        min: 0.0,
        max: 2.0,
        step: 0.25,
        defaultValue: 1.0,
      },
      {
        key: 'mode',
        label: 'Activation (0=ReLU, 1=Sigmoid)',
        min: 0,
        max: 1,
        step: 1,
        defaultValue: 0,
      },
    ],
    presets: [
      {
        id: 'healthy-gradient',
        label: 'Active Gradient Flow (ReLU)',
        description: 'Local slope = 1 lets full error signal reach hidden weight w₁.',
        values: { w1: 1.25, w2: 1.75, theta: 1.0, mode: 0 },
      },
      {
        id: 'saturated-sigmoid',
        label: 'Vanishing Sigmoid Slope',
        description: 'When σ′(z) ≤ 0.25 compounds across layers, early gradients shrink.',
        values: { w1: 2.25, w2: 2.25, theta: 1.0, mode: 1 },
      },
    ],
  },
  {
    id: 'alexnet-compute-scaling',
    title: '2012 Deep Net Scaling: ReLU vs. Vanishing Sigmoid Gradients',
    shortTitle: '2012 ReLU & GPU Scaling',
    subtitle:
      'Compare gradient magnitude across depth L when multiplying σ′(z) ≤ 0.25 vs. non-saturating ReLU on GPUs.',
    category: 'AI History & Neural Nets',
    seriesId: 'machines-that-learned',
    articleSlug: 'why-2012',
    articleTitle: 'Why 2012',
    stopNumber: 3,
    engine: 'neural-network-lab',
    formula: '‖∇_1‖ ≈ (slope)^L · ‖∇_L‖',
    decisionRule:
      'ReLU (max(0, z)) keeps positive slope = 1, preventing exponential gradient attenuation across deep layers.',
    takeaway:
      '2012 combined old backprop ideas with ImageNet scale, GPU matmul throughput, and non-saturating ReLU activations.',
    params: [
      { key: 'w1', label: 'Network Depth (Layers)', min: 1, max: 8, step: 1, defaultValue: 6 },
      {
        key: 'w2',
        label: 'Data & GPU Scale Factor',
        min: 0.5,
        max: 3.0,
        step: 0.25,
        defaultValue: 2.5,
      },
      {
        key: 'theta',
        label: 'Dropout Regularization',
        min: 0.0,
        max: 1.0,
        step: 0.25,
        defaultValue: 0.5,
      },
      {
        key: 'mode',
        label: 'Activation (0=ReLU, 1=Sigmoid)',
        min: 0,
        max: 1,
        step: 1,
        defaultValue: 0,
      },
    ],
    presets: [
      {
        id: 'alexnet-2012',
        label: '2012 ReLU + GPU + ImageNet',
        description: 'First-layer gradient stays strong across 8 layers.',
        values: { w1: 6, w2: 2.5, theta: 0.5, mode: 0 },
      },
      {
        id: '1990s-sigmoid',
        label: 'Deep Sigmoid Saturation',
        description: '0.25^6 attenuation starves early layers of gradient signal.',
        values: { w1: 6, w2: 0.75, theta: 0.0, mode: 1 },
      },
    ],
  },
  {
    id: 'attention-query-key-value',
    title: 'Scaled Dot-Product Attention (Q, K, V) Weight Matrix Simulator',
    shortTitle: 'Attention Q·Kᵀ / √d_k',
    subtitle:
      'Adjust Query-Key alignment and temperature √d_k to compare direct content-addressed lookup vs. RNN bottleneck.',
    category: 'AI History & Neural Nets',
    seriesId: 'machines-that-learned',
    articleSlug: 'attention-is-a-memory-machine',
    articleTitle: 'Attention Is a Memory Machine',
    stopNumber: 3,
    engine: 'neural-network-lab',
    formula: 'Attention(Q, K, V) = softmax(Q Kᵀ / √d_k) V',
    decisionRule:
      'Every token retrieves directly from any earlier token whose Key matches its Query, in O(1) path length.',
    takeaway:
      'Attention replaces the fixed-size sequential bottleneck with content-addressed retrieval across all positions.',
    params: [
      {
        key: 'w1',
        label: 'Query-Key Match (q·k₁)',
        min: -2.0,
        max: 3.0,
        step: 0.25,
        defaultValue: 2.5,
      },
      {
        key: 'w2',
        label: 'Competing Key (q·k₂)',
        min: -2.0,
        max: 3.0,
        step: 0.25,
        defaultValue: 0.5,
      },
      {
        key: 'theta',
        label: 'Scale √d_k Temperature',
        min: 0.5,
        max: 3.0,
        step: 0.25,
        defaultValue: 1.0,
      },
      {
        key: 'mode',
        label: 'Mode (0=Attention, 1=RNN Bottleneck)',
        min: 0,
        max: 1,
        step: 1,
        defaultValue: 0,
      },
    ],
    presets: [
      {
        id: 'sharp-content-lookup',
        label: 'Sharp Content-Addressed Match',
        description: 'Token 1 captures 84% of attention weight regardless of sequence distance.',
        values: { w1: 2.5, w2: 0.5, theta: 1.0, mode: 0 },
      },
      {
        id: 'rnn-bottleneck',
        label: 'Sequential Bottleneck Compression',
        description: 'Long-distance signal decays across sequential recurrent steps.',
        values: { w1: 2.5, w2: 0.5, theta: 2.0, mode: 1 },
      },
    ],
  },

  // =========================================================================
  // Companion Articles: Algorithmic Invariants (4 Articles)
  // =========================================================================
  {
    id: 'two-sum-complement-ledger',
    title: 'Two Sum Complement Ledger: Check-Before-Write Simulator',
    shortTitle: 'Two Sum Ledger',
    subtitle:
      'Step through nums[i], query target − nums[i] in seen[0..i−1] BEFORE inserting i, and avoid self-pairing.',
    category: 'Algorithmic Invariants',
    seriesId: 'build-the-palace',
    articleSlug: 'two-sum-complement-lens',
    articleTitle: 'Two Sum: The Complement Ledger Invariant',
    stopNumber: 2,
    engine: 'algorithmic-invariant',
    formula: 'need = target − nums[i]  ∈  seen[0..i−1]',
    decisionRule: 'Query seen[target − nums[i]] BEFORE writing seen[nums[i]] = i.',
    takeaway:
      'Querying before inserting guarantees the hash map only holds the strict past nums[0..i−1].',
    params: [
      { key: 'step', label: 'Iteration Step (i)', min: 0, max: 3, step: 1, defaultValue: 2 },
      { key: 'target', label: 'Target Sum', min: 6, max: 9, step: 3, defaultValue: 6 },
      {
        key: 'variant',
        label: 'Mode (0=Two Sum Map, 1=Two Pointers, 2=3Sum, 3=BFS Queue)',
        min: 0,
        max: 3,
        step: 1,
        defaultValue: 0,
      },
    ],
    presets: [
      {
        id: 'duplicate-trap',
        label: 'nums=[3,2,4], target=6 (Avoids 3+3 Self-Pair)',
        description:
          'At i=0 (val=3), seen is empty so 3 cannot pair with itself; at i=2 (val=4), seen[2]=1 completes [1,2].',
        values: { step: 2, target: 6, variant: 0 },
      },
    ],
  },
  {
    id: 'two-sum-sorted-pincer-sim',
    title: 'Two Sum II Sorted Pincer Row/Column Elimination Simulator',
    shortTitle: 'Sorted Pincer Proof',
    subtitle:
      'Watch L++ cross off an entire row and R−− cross off an entire column of the pair matrix in O(1) space.',
    category: 'Algorithmic Invariants',
    seriesId: 'build-the-palace',
    articleSlug: 'two-sum-sorted-pincer',
    articleTitle: 'Two Sum II: The Sorted Pincer Proof',
    stopNumber: 2,
    engine: 'algorithmic-invariant',
    formula: 'nums[L] + nums[R] > target  ⇒  R−− (column R dead)',
    decisionRule: 'Opposite-end pointers eliminate one full row or column on every comparison.',
    takeaway:
      'Monotonic order turns each comparison into a proof that eliminates n − 1 pairs at once.',
    params: [
      { key: 'step', label: 'Pincer Step', min: 0, max: 3, step: 1, defaultValue: 2 },
      { key: 'target', label: 'Target Sum', min: 9, max: 18, step: 9, defaultValue: 9 },
      { key: 'variant', label: 'Mode (1=Two Pointers)', min: 0, max: 3, step: 1, defaultValue: 1 },
    ],
    presets: [
      {
        id: 'pincer-9',
        label: 'nums=[2,7,11,15], target=9',
        description:
          '2+15=17 > 9 eliminates col 3; 2+11=13 > 9 eliminates col 2; 2+7=9 matches [1,2]!',
        values: { step: 2, target: 9, variant: 1 },
      },
    ],
  },
  {
    id: 'three-sum-pin-squeeze-sim',
    title: '3Sum Sort, Pin & Duplicate-Skip Invariant Simulator',
    shortTitle: '3Sum Pin & Squeeze',
    subtitle:
      'Pin anchor i, check nums[i] == nums[i−1] backward, and squeeze L and R across the sorted suffix.',
    category: 'Algorithmic Invariants',
    seriesId: 'build-the-palace',
    articleSlug: 'three-sum-sort-pin-squeeze',
    articleTitle: '3Sum: Sort, Pin, Squeeze & Skip Duplicates',
    stopNumber: 2,
    engine: 'algorithmic-invariant',
    formula: 'if (i > 0 && nums[i] == nums[i−1]) continue;',
    decisionRule:
      'Compare anchor i backward against i − 1 so [-1, -1, 2] is found on the first -1 and skipped on the second.',
    takeaway: 'Sorting once unlocks both the O(n) inner pincer and O(1)-space duplicate skipping.',
    params: [
      { key: 'step', label: 'Anchor & Pincer Step', min: 0, max: 3, step: 1, defaultValue: 1 },
      { key: 'target', label: 'Target (0)', min: 0, max: 0, step: 1, defaultValue: 0 },
      { key: 'variant', label: 'Mode (2=3Sum)', min: 0, max: 3, step: 1, defaultValue: 2 },
    ],
    presets: [
      {
        id: 'three-sum-zero',
        label: 'Sorted [-4, -1, -1, 0, 1, 2]',
        description:
          'Anchor i=1 (-1) finds [-1,-1,2] and [-1,0,1]; anchor i=2 (-1) is skipped via nums[i]==nums[i-1].',
        values: { step: 1, target: 0, variant: 2 },
      },
    ],
  },
  {
    id: 'bfs-two-distance-queue-sim',
    title: 'BFS Two-Distance FIFO Queue Wavefront Simulator',
    shortTitle: 'BFS Wavefront Queue',
    subtitle:
      'Inspect the FIFO queue invariant where only distance d and d + 1 coexist, and mark visited on enqueue.',
    category: 'Algorithmic Invariants',
    seriesId: 'build-the-palace',
    articleSlug: 'bfs-wavefront-invariant',
    articleTitle: 'Shortest Reach: The Two-Distance Wavefront Queue',
    stopNumber: 2,
    engine: 'algorithmic-invariant',
    formula: 'Queue = [d, …, d, d+1, …, d+1]',
    decisionRule: 'Mark visited[next] = true when enqueueing, never wait until pop.',
    takeaway:
      'A FIFO queue stays monotonically sorted by distance with at most two adjacent rings d and d + 1.',
    params: [
      { key: 'step', label: 'Wavefront Ring Step (d)', min: 0, max: 3, step: 1, defaultValue: 2 },
      {
        key: 'target',
        label: 'Enqueue Guard (1=On Enqueue)',
        min: 0,
        max: 1,
        step: 1,
        defaultValue: 1,
      },
      { key: 'variant', label: 'Mode (3=BFS Queue)', min: 0, max: 3, step: 1, defaultValue: 3 },
    ],
    presets: [
      {
        id: 'bfs-ring-2',
        label: 'Ring d = 1 → d + 1 = 2 Transition',
        description: 'Queue holds only distance-1 and distance-2 nodes in sorted FIFO order.',
        values: { step: 2, target: 1, variant: 3 },
      },
    ],
  },
];
