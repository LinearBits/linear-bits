import type { SimulatorSpec } from './simulatorStackTypes';

export const SIMULATOR_STACK_PART_2: readonly SimulatorSpec[] = [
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
];
