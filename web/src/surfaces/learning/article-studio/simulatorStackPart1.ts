import type { SimulatorSpec } from './simulatorStackTypes';

export const SIMULATOR_STACK_PART_1: readonly SimulatorSpec[] = [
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
];
