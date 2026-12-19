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
    | 'ml-mathematics'
    | 'spatial-mind'
    | 'build-the-palace'
    | 'machines-that-learned';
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
