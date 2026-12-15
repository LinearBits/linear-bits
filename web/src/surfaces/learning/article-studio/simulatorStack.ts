/**
 * Unified Topic Simulator Stack Registry.
 *
 * Powers interactive simulator units across:
 *   1. Article Reader (`ArticleDocView`)
 *   2. Block Editor & Article Composer (`ARTICLE_BLOCK.SIMULATOR` / `/simulator`)
 *   3. Ideas Board Canvas (`simulator` node kind + Library "Simulators" tab)
 */

type SimulatorEngineKind =
  | 'z-score-univariate'
  | 'mahalanobis-distance'
  | 'autoencoder-reconstruction'
  | 'isolation-forest'
  | 'anomaly-thresholding'
  | 'decay-retrieval-curve'
  | 'spatial-grid-field'
  | 'palace-route-encoding'
  | 'neural-network-lab'
  | 'algorithmic-invariant';

interface SimulatorParamSpec {
  readonly key: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly defaultValue: number;
  readonly unit?: string;
}

interface SimulatorPreset {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly values: Readonly<Record<string, number>>;
}

export interface SimulatorSpec {
  readonly id: string;
  readonly title: string;
  readonly shortTitle: string;
  readonly subtitle: string;
  readonly category:
    | 'ML Mathematics'
    | 'Memory Science'
    | 'Spatial Learning'
    | 'Practice & Method'
    | 'AI History & Neural Nets'
    | 'Algorithmic Invariants';
  readonly seriesId:
    'ml-mathematics' | 'spatial-mind' | 'build-the-palace' | 'machines-that-learned';
  readonly articleSlug: string;
  readonly articleTitle: string;
  readonly stopNumber?: number;
  readonly engine: SimulatorEngineKind;
  readonly formula: string;
  readonly decisionRule: string;
  readonly takeaway: string;
  readonly params: readonly SimulatorParamSpec[];
  readonly presets: readonly SimulatorPreset[];
}

export const SIMULATOR_STACK: readonly SimulatorSpec[] = [
  // =========================================================================
  // Series 4: Mathematics of Machine Learning — Anomaly Detection Mathematics
  // =========================================================================
  {
    id: 'z-score-univariate',
    title: '1. Z-Score (Univariate) Tail Detector',
    shortTitle: 'Z-Score (Univariate)',
    subtitle: 'Standardized distance from the mean in units of standard deviation σ.',
    category: 'ML Mathematics',
    seriesId: 'ml-mathematics',
    articleSlug: 'anomaly-detection-mathematics',
    articleTitle: 'Anomaly Detection Mathematics',
    stopNumber: 1,
    engine: 'z-score-univariate',
    formula: 'z = (x − μ) / σ',
    decisionRule: '|z| > τ  ⇒  anomaly (x < μ − τσ or x > μ + τσ)',
    takeaway: 'Simple and effective for a single roughly Gaussian feature.',
    params: [
      { key: 'x', label: 'Data point (x)', min: 10, max: 90, step: 0.5, defaultValue: 81 },
      { key: 'mu', label: 'Mean (μ)', min: 30, max: 70, step: 0.5, defaultValue: 50 },
      { key: 'sigma', label: 'Std Dev (σ)', min: 4, max: 20, step: 0.5, defaultValue: 10 },
      {
        key: 'tau',
        label: 'Threshold (τ)',
        min: 1.0,
        max: 3.5,
        step: 0.1,
        defaultValue: 2.0,
        unit: 'σ',
      },
    ],
    presets: [
      {
        id: 'right-tail-anomaly',
        label: 'Right-Tail Spike (z = +3.1)',
        description: 'Observation sits 3.1σ above μ, well past the μ + 2σ gate.',
        values: { x: 81, mu: 50, sigma: 10, tau: 2.0 },
      },
      {
        id: 'normal-core',
        label: 'Normal Core (z = +0.6)',
        description: 'Observation lies comfortably inside the central blue bell.',
        values: { x: 56, mu: 50, sigma: 10, tau: 2.0 },
      },
      {
        id: 'left-tail-drop',
        label: 'Left-Tail Drop (z = −2.7)',
        description: 'Sudden drop below μ − τσ triggers the left tail alarm.',
        values: { x: 23, mu: 50, sigma: 10, tau: 2.0 },
      },
      {
        id: 'strict-3sigma',
        label: 'Strict 3σ Rule (τ = 3.0)',
        description: 'Raising τ to 3σ reduces false alarms to 0.27% under a Gaussian.',
        values: { x: 76, mu: 50, sigma: 10, tau: 3.0 },
      },
    ],
  },
  {
    id: 'mahalanobis-distance',
    title: '2. Mahalanobis Distance (Multivariate)',
    shortTitle: 'Mahalanobis Distance',
    subtitle: 'Covariance-aware elliptical distance across correlated features (x₁, x₂).',
    category: 'ML Mathematics',
    seriesId: 'ml-mathematics',
    articleSlug: 'anomaly-detection-mathematics',
    articleTitle: 'Anomaly Detection Mathematics',
    stopNumber: 2,
    engine: 'mahalanobis-distance',
    formula: 'D² = (x − μ)ᵀ Σ⁻¹ (x − μ)',
    decisionRule: 'D² > τ  ⇒  anomaly',
    takeaway:
      'Accounts for feature correlations so off-axis outliers cannot hide inside normal marginal ranges.',
    params: [
      { key: 'x1', label: 'Feature x₁', min: -3.0, max: 3.0, step: 0.1, defaultValue: 1.4 },
      { key: 'x2', label: 'Feature x₂', min: -3.0, max: 3.0, step: 0.1, defaultValue: -1.3 },
      {
        key: 'rho',
        label: 'Correlation (ρ)',
        min: -0.85,
        max: 0.88,
        step: 0.05,
        defaultValue: 0.8,
      },
      { key: 'tau', label: 'Cutoff (τ on D²)', min: 2.0, max: 9.0, step: 0.25, defaultValue: 4.6 },
    ],
    presets: [
      {
        id: 'off-axis-outlier',
        label: 'Off-Axis Anomaly (Euclidean Misses!)',
        description:
          'Neither x₁ nor x₂ is extreme alone, but together they violate positive correlation ρ = 0.80.',
        values: { x1: 1.4, x2: -1.3, rho: 0.8, tau: 4.6 },
      },
      {
        id: 'on-axis-normal',
        label: 'Correlated Normal Trend',
        description: 'Both x₁ and x₂ are high (+1.8, +1.7), lying right along the major axis of Σ.',
        values: { x1: 1.8, x2: 1.7, rho: 0.8, tau: 4.6 },
      },
      {
        id: 'extreme-tip',
        label: 'Extreme Diagonal Tip',
        description: 'Point follows the correlation axis but sits too far from the center μ.',
        values: { x1: 2.7, x2: 2.6, rho: 0.75, tau: 4.6 },
      },
      {
        id: 'uncorrelated',
        label: 'Uncorrelated (ρ = 0 → Euclidean)',
        description: 'When Σ = I, the Mahalanobis ellipse collapses to a Euclidean circle.',
        values: { x1: 1.4, x2: -1.3, rho: 0.0, tau: 4.6 },
      },
    ],
  },
  {
    id: 'autoencoder-reconstruction',
    title: '3. Reconstruction Error (Autoencoder)',
    shortTitle: 'Autoencoder Error',
    subtitle:
      'Compress x → z via Encoder f, reconstruct x̂ via Decoder g, and measure e(x) = ‖x − x̂‖₂².',
    category: 'ML Mathematics',
    seriesId: 'ml-mathematics',
    articleSlug: 'anomaly-detection-mathematics',
    articleTitle: 'Anomaly Detection Mathematics',
    stopNumber: 3,
    engine: 'autoencoder-reconstruction',
    formula: 'e(x) = ‖x − x̂‖₂² = Σᵢ₌₁ᵈ (xᵢ − x̂ᵢ)²',
    decisionRule: 'e(x) > τ  ⇒  anomaly',
    takeaway:
      'An autoencoder trained on normal data fails to reconstruct novel anomaly patterns through its bottleneck.',
    params: [
      { key: 'pattern', label: 'Input Signal Mode', min: 0, max: 3, step: 1, defaultValue: 1 },
      { key: 'bottleneck', label: 'Latent Dim dim(z)', min: 1, max: 8, step: 1, defaultValue: 2 },
      {
        key: 'spike',
        label: 'Anomaly Perturbation',
        min: 0.0,
        max: 2.0,
        step: 0.1,
        defaultValue: 1.3,
      },
      { key: 'tau', label: 'Error Cutoff (τ)', min: 0.2, max: 3.0, step: 0.1, defaultValue: 0.9 },
    ],
    presets: [
      {
        id: 'spiky-anomaly',
        label: 'Spiky Sensor Fault',
        description:
          'Sharp high-frequency spike cannot pass through the 2D smooth latent bottleneck.',
        values: { pattern: 1, bottleneck: 2, spike: 1.3, tau: 0.9 },
      },
      {
        id: 'normal-wave',
        label: 'Clean Normal Manifold',
        description:
          'Smooth periodic pattern learned during training reconstructs with near-zero residual.',
        values: { pattern: 0, bottleneck: 2, spike: 0.15, tau: 0.9 },
      },
      {
        id: 'phase-glitch',
        label: 'Inverted Phase Glitch',
        description:
          'Structural inversion across middle dimensions produces large squared error across all bars.',
        values: { pattern: 2, bottleneck: 2, spike: 1.4, tau: 0.9 },
      },
      {
        id: 'overwide-bottleneck',
        label: 'Identity Trap (dim(z) = 8)',
        description:
          'If the bottleneck is too wide, the autoencoder memorizes anomalies too and misses them!',
        values: { pattern: 1, bottleneck: 8, spike: 1.3, tau: 0.9 },
      },
    ],
  },
  {
    id: 'isolation-forest',
    title: '4. Isolation-Based Anomaly Score (Isolation Forest)',
    shortTitle: 'Isolation Forest',
    subtitle: 'Random axis-parallel splits isolate rare outliers in short path lengths h(x).',
    category: 'ML Mathematics',
    seriesId: 'ml-mathematics',
    articleSlug: 'anomaly-detection-mathematics',
    articleTitle: 'Anomaly Detection Mathematics',
    stopNumber: 4,
    engine: 'isolation-forest',
    formula: 's(x) = 2^(−E[h(x)] / c(n))',
    decisionRule: 's(x) → 1 ⇒ anomaly  |  sklearn score_samples(): lower ⇒ anomaly',
    takeaway:
      'Anomalies are few and different, so random axis splits isolate them near the root (small h(x)).',
    params: [
      {
        key: 'pointIdx',
        label: 'Target Point (0=Outlier, 1=Fringe, 2=Core)',
        min: 0,
        max: 2,
        step: 1,
        defaultValue: 0,
      },
      {
        key: 'sampleSize',
        label: 'Subsample Size (n)',
        min: 32,
        max: 256,
        step: 32,
        defaultValue: 128,
      },
      { key: 'trees', label: 'Ensemble Trees (T)', min: 10, max: 200, step: 10, defaultValue: 100 },
      {
        key: 'sklearnMode',
        label: 'Score Convention (0=Paper, 1=sklearn)',
        min: 0,
        max: 1,
        step: 1,
        defaultValue: 0,
      },
    ],
    presets: [
      {
        id: 'lone-outlier',
        label: 'Isolated Outlier (h = 1.8)',
        description:
          'Separated on the 1st or 2nd random cut: E[h(x)] ≪ c(n), driving s(x) close to 1.0.',
        values: { pointIdx: 0, sampleSize: 128, trees: 100, sklearnMode: 0 },
      },
      {
        id: 'dense-core',
        label: 'Dense Cluster Core (h = 8.4)',
        description:
          'Requires many nested cuts to separate from neighbors: E[h(x)] ≥ c(n), so s(x) < 0.5.',
        values: { pointIdx: 2, sampleSize: 128, trees: 100, sklearnMode: 0 },
      },
      {
        id: 'fringe-border',
        label: 'Cluster Fringe (h = 4.5)',
        description: 'Intermediate path depth sits near the decision boundary s(x) ≈ 0.58.',
        values: { pointIdx: 1, sampleSize: 128, trees: 100, sklearnMode: 0 },
      },
      {
        id: 'sklearn-convention',
        label: 'scikit-learn score_samples() Mode',
        description:
          'Flips sign so more negative values indicate stronger anomalies (predict = −1).',
        values: { pointIdx: 0, sampleSize: 128, trees: 100, sklearnMode: 1 },
      },
    ],
  },
  {
    id: 'anomaly-thresholding',
    title: '5. Thresholding & Contamination Decision Lab',
    shortTitle: 'Thresholding Lab',
    subtitle:
      'Convert continuous anomaly scores s(x) into binary flags via percentile, μ + kσ, or max-F₁.',
    category: 'ML Mathematics',
    seriesId: 'ml-mathematics',
    articleSlug: 'anomaly-detection-mathematics',
    articleTitle: 'Anomaly Detection Mathematics',
    stopNumber: 5,
    engine: 'anomaly-thresholding',
    formula: 'ŷ(x) = 1[ s(x) ≥ τ ]',
    decisionRule: 's(x) ≥ τ ⇒ Anomaly (rose)  |  s(x) < τ ⇒ Normal (blue)',
    takeaway:
      'Thresholding converts a continuous score or error into a final action balanced against false alarms.',
    params: [
      { key: 'tau', label: 'Threshold (τ)', min: 0.15, max: 0.85, step: 0.02, defaultValue: 0.5 },
      {
        key: 'strategy',
        label: 'Rule (0=Manual, 1=Top 20%, 2=μ+2σ, 3=Max F₁)',
        min: 0,
        max: 3,
        step: 1,
        defaultValue: 0,
      },
      {
        key: 'noise',
        label: 'Score Overlap Noise',
        min: 0.0,
        max: 0.25,
        step: 0.05,
        defaultValue: 0.05,
      },
    ],
    presets: [
      {
        id: 'balanced-f1',
        label: 'Validation Max-F₁ (τ = 0.50)',
        description:
          'Separates the 5 true anomalies above τ = 0.50 with high precision and recall.',
        values: { tau: 0.5, strategy: 3, noise: 0.05 },
      },
      {
        id: 'percentile-rule',
        label: 'Percentile Cutoff (Top 20%)',
        description:
          'Flags a fixed expected contamination proportion (e.g., contamination=0.20 in IsolationForest).',
        values: { tau: 0.54, strategy: 1, noise: 0.05 },
      },
      {
        id: 'mean-plus-ksigma',
        label: 'Parametric Mean + 2σ',
        description: 'Sets τ = μ_s + 2σ_s directly from the empirical score distribution.',
        values: { tau: 0.62, strategy: 2, noise: 0.05 },
      },
      {
        id: 'aggressive-low-tau',
        label: 'High-Sensitivity / Low τ (0.32)',
        description: 'Catches every anomaly (100% recall) at the cost of false positives.',
        values: { tau: 0.32, strategy: 0, noise: 0.1 },
      },
    ],
  },

  // =========================================================================
  // Series 1: The Spatial Mind (6 Articles)
  // =========================================================================
  {
    id: 'road-cue-anchor',
    title: 'Route Cue vs. Loose Fact Recovery Simulator',
    shortTitle: 'Route Cue Recovery',
    subtitle:
      'Compare retrieval probability when a fact is anchored to an ordered road stop vs. left unanchored.',
    category: 'Memory Science',
    seriesId: 'spatial-mind',
    articleSlug: 'why-you-remember-the-road',
    articleTitle: 'Why You Can Still Walk a Childhood Street in the Dark',
    stopNumber: 6,
    engine: 'decay-retrieval-curve',
    formula: 'P(recall | cue) = 1 − exp(−λ · cues · stability / t)',
    decisionRule: 'Spatial route cues supply an ordered search path when free recall stalls.',
    takeaway:
      'A reachable place provides a retrieval handle that reconstructs ideas which feel lost on a blank page.',
    params: [
      {
        key: 'days',
        label: 'Days Elapsed (t)',
        min: 1,
        max: 30,
        step: 1,
        defaultValue: 7,
        unit: 'd',
      },
      {
        key: 'cueStrength',
        label: 'Spatial Anchor Richness',
        min: 1,
        max: 5,
        step: 0.5,
        defaultValue: 4.0,
      },
      { key: 'interference', label: 'Competing Facts', min: 1, max: 10, step: 1, defaultValue: 4 },
    ],
    presets: [
      {
        id: 'anchored-route',
        label: 'Anchored to Familiar Route',
        description: 'Rich spatial cues hold recall above 80% at day 7.',
        values: { days: 7, cueStrength: 4.5, interference: 3 },
      },
      {
        id: 'loose-fact',
        label: 'Unanchored Loose Fact',
        description: 'Without a spatial address, competing facts crush free recall.',
        values: { days: 7, cueStrength: 1.0, interference: 7 },
      },
    ],
  },
  {
    id: 'memory-consolidation-clock',
    title: 'Synaptic & Systems Consolidation Clock',
    shortTitle: 'Consolidation Clock',
    subtitle:
      'Trace early synaptic tagging, sleep replay stabilization, and the reconsolidation update window.',
    category: 'Memory Science',
    seriesId: 'spatial-mind',
    articleSlug: 'how-a-memory-is-made',
    articleTitle: 'How a Memory Is Made',
    stopNumber: 2,
    engine: 'decay-retrieval-curve',
    formula: 'S(t) = w_syn·e^(−t/τ₁) + w_sys·(1 − e^(−t/τ₂))',
    decisionRule:
      'Sleep replay transfers fragile hippocampal traces into durable neocortical networks.',
    takeaway:
      'Encoding is only the start; consolidation and retrieval replay determine what survives.',
    params: [
      {
        key: 'days',
        label: 'Hours Since Encoding',
        min: 1,
        max: 48,
        step: 1,
        defaultValue: 16,
        unit: 'h',
      },
      {
        key: 'cueStrength',
        label: 'Sleep Replay Cycles',
        min: 0,
        max: 5,
        step: 0.5,
        defaultValue: 3.5,
      },
      {
        key: 'interference',
        label: 'Retroactive Distraction',
        min: 1,
        max: 10,
        step: 1,
        defaultValue: 3,
      },
    ],
    presets: [
      {
        id: 'sleep-replay',
        label: 'With Sleep Replay',
        description: 'Systems consolidation stabilizes the trace as synaptic potentiation fades.',
        values: { days: 24, cueStrength: 4.5, interference: 2 },
      },
      {
        id: 'sleep-deprived',
        label: 'Blocked Replay',
        description: 'Without replay, early trace decays before neocortical stabilization.',
        values: { days: 24, cueStrength: 0.5, interference: 6 },
      },
    ],
  },
  {
    id: 'recognition-vs-recall-curve',
    title: 'Rereading Familiarity vs. Retrieval Practice Simulator',
    shortTitle: 'Recognition vs. Recall',
    subtitle:
      'Why fluency during rereading inflates confidence while delayed free recall collapses without testing.',
    category: 'Practice & Method',
    seriesId: 'spatial-mind',
    articleSlug: 'recognition-is-not-recall',
    articleTitle: 'Recognition Is Not Recall',
    stopNumber: 4,
    engine: 'decay-retrieval-curve',
    formula: 'Gap = Fluency(reread) − Recall(delayed)',
    decisionRule:
      'Test yourself cold before looking; restudy wins for 5 minutes, retrieval wins after a week.',
    takeaway:
      'Recognizing a supplied answer uses familiarity; producing it on a blank page requires practiced retrieval paths.',
    params: [
      {
        key: 'days',
        label: 'Test Delay (Days)',
        min: 1,
        max: 21,
        step: 1,
        defaultValue: 7,
        unit: 'd',
      },
      {
        key: 'cueStrength',
        label: 'Cold Retrieval Attempts',
        min: 0,
        max: 5,
        step: 1,
        defaultValue: 3,
      },
      {
        key: 'interference',
        label: 'Passive Reread Passes',
        min: 1,
        max: 8,
        step: 1,
        defaultValue: 4,
      },
    ],
    presets: [
      {
        id: 'tested-recall',
        label: '3 Cold Retrievals + Feedback',
        description: 'Durable delayed recall with calibrated confidence.',
        values: { days: 7, cueStrength: 4, interference: 2 },
      },
      {
        id: 'illusion-of-competence',
        label: '6 Rereads, 0 Self-Tests',
        description: 'High immediate familiarity, steep 7-day drop.',
        values: { days: 7, cueStrength: 0, interference: 7 },
      },
    ],
  },
  {
    id: 'hippocampal-place-grid',
    title: 'Hippocampal Place Field & Entorhinal Grid Lattice',
    shortTitle: 'Place & Grid Fields',
    subtitle:
      'Move a navigator across a room to see localized CA1 place cells and hexagonal MEC grid firing fields.',
    category: 'Spatial Learning',
    seriesId: 'spatial-mind',
    articleSlug: 'your-mind-is-a-map',
    articleTitle: 'Your Mind Is a Map',
    stopNumber: 2,
    engine: 'spatial-grid-field',
    formula: 'G(x, y) = Σₖ₌₁³ cos(ω · uₖ · [x, y]ᵀ)',
    decisionRule:
      'Place cells fire at one address; grid cells tile 2D space in a 60° hexagonal metric.',
    takeaway: 'Navigation and episodic memory share the hippocampal-entorhinal coordinate system.',
    params: [
      {
        key: 'posX',
        label: 'Navigator X Position',
        min: 0.1,
        max: 0.9,
        step: 0.05,
        defaultValue: 0.5,
      },
      {
        key: 'posY',
        label: 'Navigator Y Position',
        min: 0.1,
        max: 0.9,
        step: 0.05,
        defaultValue: 0.45,
      },
      {
        key: 'scale',
        label: 'Grid Module Scale (λ)',
        min: 1.5,
        max: 4.5,
        step: 0.25,
        defaultValue: 2.5,
      },
    ],
    presets: [
      {
        id: 'grid-vertex',
        label: 'Hexagonal Grid Firing Peak',
        description: 'Navigator stands directly on a 60° grid lattice node.',
        values: { posX: 0.5, posY: 0.5, scale: 2.5 },
      },
      {
        id: 'place-corner',
        label: 'North-East Place Cell Field',
        description: 'Localized place field lights up near the doorway.',
        values: { posX: 0.75, posY: 0.25, scale: 3.0 },
      },
    ],
  },
  {
    id: 'conceptual-2d-space',
    title: '2D Conceptual Feature-Space Navigator',
    shortTitle: 'Conceptual 2D Map',
    subtitle:
      'Navigate non-physical feature dimensions (neck length × leg length) using the same 6-fold grid metric.',
    category: 'Spatial Learning',
    seriesId: 'spatial-mind',
    articleSlug: 'the-map-is-not-only-for-places',
    articleTitle: 'The Map Is Not Only for Places',
    stopNumber: 1,
    engine: 'spatial-grid-field',
    formula: 'θ_concept = atan2(Δfeature₂, Δfeature₁) mod 60°',
    decisionRule:
      'Continuous relational dimensions organize into navigable 2D mental trajectories.',
    takeaway:
      'Even when there is no physical landscape, the brain maps continuous relationships spatially.',
    params: [
      {
        key: 'posX',
        label: 'Concept Axis 1 (Neck Length)',
        min: 0.1,
        max: 0.9,
        step: 0.05,
        defaultValue: 0.65,
      },
      {
        key: 'posY',
        label: 'Concept Axis 2 (Leg Length)',
        min: 0.1,
        max: 0.9,
        step: 0.05,
        defaultValue: 0.35,
      },
      {
        key: 'scale',
        label: 'Relational Resolution',
        min: 1.5,
        max: 4.5,
        step: 0.25,
        defaultValue: 3.0,
      },
    ],
    presets: [
      {
        id: 'diagonal-trajectory',
        label: '60° Relational Trajectory',
        description: 'Moving along a 60° conceptual vector aligns with grid hex-symmetry.',
        values: { posX: 0.65, posY: 0.35, scale: 3.0 },
      },
      {
        id: 'origin-prototype',
        label: 'Central Prototype Concept',
        description: 'Balanced feature coordinates in the middle of the space.',
        values: { posX: 0.5, posY: 0.5, scale: 2.25 },
      },
    ],
  },
  {
    id: 'loci-collision-builder',
    title: 'Method of Loci Scene Collision & Recall Tester',
    shortTitle: 'Scene Collision Builder',
    subtitle:
      'Test how ordered stops + physical causal contact outperform passive icons during route recall.',
    category: 'Practice & Method',
    seriesId: 'spatial-mind',
    articleSlug: 'engineering-memory-scenes',
    articleTitle: 'How to Build a Room That Holds',
    stopNumber: 4,
    engine: 'palace-route-encoding',
    formula: 'Recall = OrderDistinctness × CausalContact × RetrievalCheck',
    decisionRule:
      'Every stop needs a fixed address and one physical collision connecting cue to meaning.',
    takeaway:
      'A memory scene works when the locus is ordered, the interaction is causal, and you walk it back cold.',
    params: [
      { key: 'stops', label: 'Route Stops', min: 3, max: 7, step: 1, defaultValue: 5 },
      {
        key: 'distinctness',
        label: 'Address Distinctness',
        min: 1,
        max: 5,
        step: 0.5,
        defaultValue: 4.5,
      },
      {
        key: 'collision',
        label: 'Causal Collision Force',
        min: 1,
        max: 5,
        step: 0.5,
        defaultValue: 4.5,
      },
    ],
    presets: [
      {
        id: 'causal-collision',
        label: 'Ordered Route + Causal Contact',
        description: 'High distinctness and physical collision yield 95% ordered recall.',
        values: { stops: 5, distinctness: 4.5, collision: 4.5 },
      },
      {
        id: 'passive-icons',
        label: 'Crowded Stops + Passive Icons',
        description: 'Similar stops and static props blur together during recall.',
        values: { stops: 7, distinctness: 1.5, collision: 1.5 },
      },
    ],
  },

  // =========================================================================
  // Series 2: Build the Palace (5 Articles)
  // =========================================================================
  {
    id: 'palace-route-survey',
    title: 'First Palace 5-Stop Route Survey & Collision Checker',
    shortTitle: 'Palace Route Survey',
    subtitle:
      'Verify stop spacing, forward-only traversal order, and zero doorway collisions before placing facts.',
    category: 'Practice & Method',
    seriesId: 'build-the-palace',
    articleSlug: 'choose-your-first-palace',
    articleTitle: 'Choose Your First Palace',
    stopNumber: 3,
    engine: 'palace-route-encoding',
    formula: 'RouteReady = minᵢ(Distance(stopᵢ, stopᵢ₊₁)) > d_min',
    decisionRule:
      'Walk the empty route forward and backward from memory before encoding a single item.',
    takeaway:
      'Prepare and test the ordered addresses first so new material never has to fight an unstable path.',
    params: [
      { key: 'stops', label: 'Prepared Stops', min: 3, max: 7, step: 1, defaultValue: 5 },
      {
        key: 'distinctness',
        label: 'Stop Separation',
        min: 1,
        max: 5,
        step: 0.5,
        defaultValue: 4.5,
      },
      {
        key: 'collision',
        label: 'Order Rope Stability',
        min: 1,
        max: 5,
        step: 0.5,
        defaultValue: 4.0,
      },
    ],
    presets: [
      {
        id: 'clean-5-stops',
        label: '5 Distinct Room Stops',
        description: 'Clear visual separation and locked traversal order.',
        values: { stops: 5, distinctness: 4.5, collision: 4.5 },
      },
      {
        id: 'identical-desks',
        label: '5 Identical Cubicles (Collision!)',
        description: 'Stops look alike, causing order swaps during retrieval.',
        values: { stops: 5, distinctness: 1.5, collision: 2.0 },
      },
    ],
  },
  {
    id: 'encoding-grammar-lab',
    title: 'Encoding Grammar: Physical Interaction vs. Static Prop',
    shortTitle: 'Encoding Grammar Lab',
    subtitle:
      'Compare recall strength when two objects physically wedge/collide at a doorway vs. stand apart.',
    category: 'Practice & Method',
    seriesId: 'build-the-palace',
    articleSlug: 'the-encoding-grammar',
    articleTitle: 'The Encoding Grammar',
    stopNumber: 2,
    engine: 'palace-route-encoding',
    formula: 'P(retrieve B | A) ∝ InteractionForce(A ↔ B)',
    decisionRule:
      'Join the locus and the cue in one physical verb so seeing the doorway forces the action back.',
    takeaway: 'One causal collision between object and address beats ten decorative symbols.',
    params: [
      { key: 'stops', label: 'Active Scene Elements', min: 3, max: 7, step: 1, defaultValue: 4 },
      {
        key: 'distinctness',
        label: 'Doorway Anchor Clarity',
        min: 1,
        max: 5,
        step: 0.5,
        defaultValue: 4.0,
      },
      {
        key: 'collision',
        label: 'Verb Coupling Strength',
        min: 1,
        max: 5,
        step: 0.5,
        defaultValue: 5.0,
      },
    ],
    presets: [
      {
        id: 'wedged-lamp',
        label: 'Joined Action (Lamp Wedged in Piano)',
        description: 'Retrieving the doorway immediately pulls back the coupled object.',
        values: { stops: 4, distinctness: 4.5, collision: 5.0 },
      },
      {
        id: 'separate-props',
        label: 'Unjoined Props Standing Apart',
        description: 'You remember the room but forget what sat on the table.',
        values: { stops: 6, distinctness: 3.5, collision: 1.0 },
      },
    ],
  },
  {
    id: 'spaced-walk-scheduler',
    title: 'Spaced Retrieval Walk & Hook Repair Scheduler',
    shortTitle: 'Spaced Walk Scheduler',
    subtitle:
      'Simulate expanding walk intervals (1d → 3d → 7d → 21d) and targeted repair of weak stops.',
    category: 'Practice & Method',
    seriesId: 'build-the-palace',
    articleSlug: 'walking-the-route-again',
    articleTitle: 'Walking the Route Again',
    stopNumber: 2,
    engine: 'decay-retrieval-curve',
    formula: 'I_{k+1} = I_k · (1 + α · RecallSuccess)',
    decisionRule:
      'Walk the route cold first, mark only the stop that hesitated, and repair that single hook.',
    takeaway:
      'Expanding retrieval walks stabilize the entire palace while spending effort only on weak addresses.',
    params: [
      {
        key: 'days',
        label: 'Days Since First Build',
        min: 1,
        max: 30,
        step: 1,
        defaultValue: 14,
        unit: 'd',
      },
      { key: 'cueStrength', label: 'Spaced Walk Count', min: 0, max: 5, step: 1, defaultValue: 3 },
      {
        key: 'interference',
        label: 'Unrepaired Weak Stops',
        min: 0,
        max: 6,
        step: 1,
        defaultValue: 1,
      },
    ],
    presets: [
      {
        id: 'expanding-walks',
        label: 'Day 1, 3, 7, 14 Schedule',
        description: 'Three cold walks lock retention above 90% at two weeks.',
        values: { days: 14, cueStrength: 4, interference: 1 },
      },
      {
        id: 'never-walked',
        label: 'Built Once, Never Walked',
        description: 'Unwalked stops fade by week two.',
        values: { days: 14, cueStrength: 0, interference: 5 },
      },
    ],
  },
  {
    id: 'active-vs-passive-navigation',
    title: 'Active Choice vs. Turn-by-Turn GPS Map Explorer',
    shortTitle: 'Active vs. Passive Map',
    subtitle:
      'See how active decision-making at intersections builds a connected relational graph vs. a fragile strip.',
    category: 'Spatial Learning',
    seriesId: 'build-the-palace',
    articleSlug: 'learning-by-moving',
    articleTitle: 'Learning by Moving',
    stopNumber: 2,
    engine: 'spatial-grid-field',
    formula: 'MapConnectivity = ActiveChoices / TotalIntersections',
    decisionRule:
      'Choose the turn yourself before checking the guide so intersections link into a 2D map.',
    takeaway:
      'Following turn-by-turn instructions builds a rigid 1D strip; active decisions build a flexible 2D map.',
    params: [
      {
        key: 'posX',
        label: 'Explorer X Junction',
        min: 0.1,
        max: 0.9,
        step: 0.05,
        defaultValue: 0.6,
      },
      {
        key: 'posY',
        label: 'Explorer Y Junction',
        min: 0.1,
        max: 0.9,
        step: 0.05,
        defaultValue: 0.4,
      },
      {
        key: 'scale',
        label: 'Active Exploration Breadth',
        min: 1.5,
        max: 4.5,
        step: 0.25,
        defaultValue: 3.5,
      },
    ],
    presets: [
      {
        id: 'active-survey',
        label: 'Self-Directed Detour & Survey',
        description: 'High relational coverage enables shortcuts when a road is blocked.',
        values: { posX: 0.6, posY: 0.4, scale: 3.75 },
      },
      {
        id: 'passive-gps',
        label: 'Passive Turn-by-Turn Strip',
        description: 'Narrow corridor leaves surrounding landmarks unmapped.',
        values: { posX: 0.2, posY: 0.8, scale: 1.5 },
      },
    ],
  },
  {
    id: 'abstract-door-distinction',
    title: 'Abstract Concept Door Separation Simulator',
    shortTitle: 'Abstract Door Separation',
    subtitle:
      'Assign confusable abstract definitions to separate physical doors with contrasting mechanical rules.',
    category: 'Practice & Method',
    seriesId: 'build-the-palace',
    articleSlug: 'palaces-for-abstract-material',
    articleTitle: 'Palaces for Abstract Material',
    stopNumber: 3,
    engine: 'palace-route-encoding',
    formula: 'ConfusionRate = exp(−AddressSeparation × RuleContrast)',
    decisionRule:
      'Understand the distinction first, then give each side of the contrast its own physical address.',
    takeaway:
      'A palace cannot replace comprehension, but separate doors stop two similar definitions from swapping places.',
    params: [
      { key: 'stops', label: 'Contrasted Concept Pairs', min: 2, max: 6, step: 1, defaultValue: 4 },
      {
        key: 'distinctness',
        label: 'Doorway Separation',
        min: 1,
        max: 5,
        step: 0.5,
        defaultValue: 4.5,
      },
      {
        key: 'collision',
        label: 'Physical Rule Contrast',
        min: 1,
        max: 5,
        step: 0.5,
        defaultValue: 4.5,
      },
    ],
    presets: [
      {
        id: 'separated-doors',
        label: 'Separate Doors + Opposite Mechanics',
        description: 'Zero swap errors between confusable terms (e.g., Precision vs. Recall).',
        values: { stops: 4, distinctness: 4.5, collision: 4.5 },
      },
      {
        id: 'shared-shelf',
        label: 'Both Terms on Same Shelf',
        description: 'You remember both definitions exist, but flip which is which.',
        values: { stops: 4, distinctness: 1.0, collision: 2.0 },
      },
    ],
  },

  // =========================================================================
  // Series 3: Machines That Learned (6 Articles)
  // =========================================================================
  {
    id: 'mcculloch-pitts-hebb-unit',
    title: 'McCulloch–Pitts Threshold Gate & Hebbian Synapse Lab',
    shortTitle: 'McCulloch–Pitts & Hebb',
    subtitle:
      'Toggle binary inputs x₁, x₂, threshold θ, and co-activation to see 1943 logic vs. 1949 Hebbian weight growth.',
    category: 'AI History & Neural Nets',
    seriesId: 'machines-that-learned',
    articleSlug: 'the-neuron-that-was-not-alive',
    articleTitle: 'The Neuron That Was Not Alive',
    stopNumber: 2,
    engine: 'neural-network-lab',
    formula: 'y = 1[ Σᵢ wᵢxᵢ ≥ θ ]   |   Δwᵢ = η · xᵢ · y',
    decisionRule:
      'Fires when weighted sum crosses θ; co-active synapses strengthen via Δw = η·x·y.',
    takeaway:
      'McCulloch & Pitts showed neurons could compute logic; Hebb proposed that changing weights could store learning.',
    params: [
      {
        key: 'w1',
        label: 'Weight w₁ (Hebbian)',
        min: -2.0,
        max: 3.0,
        step: 0.25,
        defaultValue: 1.5,
      },
      { key: 'w2', label: 'Weight w₂', min: -2.0, max: 3.0, step: 0.25, defaultValue: 1.5 },
      { key: 'theta', label: 'Threshold (θ)', min: 0.5, max: 3.5, step: 0.25, defaultValue: 2.0 },
      {
        key: 'mode',
        label: 'Gate (0=AND, 1=OR, 2=XOR Test)',
        min: 0,
        max: 2,
        step: 1,
        defaultValue: 0,
      },
    ],
    presets: [
      {
        id: 'and-gate',
        label: 'AND Gate (θ = 2.0)',
        description: 'Requires both inputs x₁=1 and x₂=1 to cross θ = 2.0.',
        values: { w1: 1.25, w2: 1.25, theta: 2.0, mode: 0 },
      },
      {
        id: 'or-gate',
        label: 'OR Gate (θ = 1.0)',
        description: 'Either active input suffices to cross θ = 1.0.',
        values: { w1: 1.5, w2: 1.5, theta: 1.0, mode: 1 },
      },
    ],
  },
  {
    id: 'perceptron-xor-boundary',
    title: 'Rosenblatt Perceptron Linear Separator & XOR Impossibility Lab',
    shortTitle: 'Perceptron & XOR Line',
    subtitle:
      'Rotate the linear hyperplane w₁x₁ + w₂x₂ = θ across AND, OR, and the non-separable XOR corners.',
    category: 'AI History & Neural Nets',
    seriesId: 'machines-that-learned',
    articleSlug: 'the-perceptron-and-the-line',
    articleTitle: 'The Perceptron and the Line',
    stopNumber: 3,
    engine: 'neural-network-lab',
    formula: 'ŷ = sign(w₁x₁ + w₂x₂ − θ)',
    decisionRule:
      'One linear layer converges iff classes are linearly separable; XOR requires a hidden representation.',
    takeaway:
      'A single hyperplane can separate AND and OR, but opposite corners of XOR require a multi-layer transform.',
    params: [
      { key: 'w1', label: 'Slope Weight w₁', min: -2.5, max: 2.5, step: 0.25, defaultValue: 1.5 },
      { key: 'w2', label: 'Slope Weight w₂', min: -2.5, max: 2.5, step: 0.25, defaultValue: 1.5 },
      {
        key: 'theta',
        label: 'Bias Offset (θ)',
        min: -1.0,
        max: 3.0,
        step: 0.25,
        defaultValue: 0.75,
      },
      {
        key: 'mode',
        label: 'Dataset (0=AND, 1=OR, 2=XOR)',
        min: 0,
        max: 2,
        step: 1,
        defaultValue: 2,
      },
    ],
    presets: [
      {
        id: 'xor-impossibility',
        label: 'XOR Opposite Corners (Impossible for 1 Line)',
        description:
          'No straight line can put (0,1) and (1,0) on one side while keeping (0,0) and (1,1) on the other.',
        values: { w1: 1.5, w2: 1.5, theta: 1.5, mode: 2 },
      },
      {
        id: 'separable-and',
        label: 'Linearly Separable AND',
        description: 'Perceptron convergence theorem guarantees finding this separator.',
        values: { w1: 1.5, w2: 1.5, theta: 2.0, mode: 0 },
      },
    ],
  },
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

const BY_ID = new Map<string, SimulatorSpec>(SIMULATOR_STACK.map((spec) => [spec.id, spec]));

export const DEFAULT_SIMULATOR_ID = 'z-score-univariate';

export function getSimulatorSpec(id: string | undefined): SimulatorSpec {
  if (id && BY_ID.has(id)) return BY_ID.get(id)!;
  return BY_ID.get(DEFAULT_SIMULATOR_ID)!;
}

export function defaultSimulatorParams(spec: SimulatorSpec): Record<string, number> {
  const out: Record<string, number> = {};
  for (const param of spec.params) {
    out[param.key] = param.defaultValue;
  }
  return out;
}

export function searchSimulators(query: string, category?: string): SimulatorSpec[] {
  const needle = query.trim().toLocaleLowerCase();
  return SIMULATOR_STACK.filter((spec) => {
    if (category && category !== 'All' && spec.category !== category) return false;
    if (!needle) return true;
    const hay =
      `${spec.id} ${spec.title} ${spec.shortTitle} ${spec.subtitle} ${spec.category} ${spec.articleTitle} ${spec.formula} ${spec.takeaway}`.toLocaleLowerCase();
    return hay.includes(needle);
  });
}
