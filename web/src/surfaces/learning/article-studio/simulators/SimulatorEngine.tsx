import type { ReactNode } from 'react';
import type { SimulatorSpec } from '../simulatorStack';
import { AlgorithmicInvariantEngine } from './AlgorithmicInvariantEngine';
import { AutoencoderEngine } from './AutoencoderEngine';
import { DecayRetrievalEngine } from './DecayRetrievalEngine';
import { IsolationForestEngine } from './IsolationForestEngine';
import { MahalanobisEngine } from './MahalanobisEngine';
import { NeuralNetworkEngine } from './NeuralNetworkEngine';
import { PalaceRouteEngine } from './PalaceRouteEngine';
import { SpatialGridEngine } from './SpatialGridEngine';
import { ThresholdingEngine } from './ThresholdingEngine';
import { ZScoreEngine } from './ZScoreEngine';

type EngineValues = Readonly<Record<string, number>>;

const ENGINES: Readonly<
  Record<SimulatorSpec['engine'], (spec: SimulatorSpec, values: EngineValues) => ReactNode>
> = {
  'z-score-univariate': (_spec, values) => <ZScoreEngine values={values} />,
  'mahalanobis-distance': (_spec, values) => <MahalanobisEngine values={values} />,
  'autoencoder-reconstruction': (_spec, values) => <AutoencoderEngine values={values} />,
  'isolation-forest': (_spec, values) => <IsolationForestEngine values={values} />,
  'anomaly-thresholding': (_spec, values) => <ThresholdingEngine values={values} />,
  'decay-retrieval-curve': (spec, values) => <DecayRetrievalEngine spec={spec} values={values} />,
  'spatial-grid-field': (spec, values) => <SpatialGridEngine spec={spec} values={values} />,
  'palace-route-encoding': (spec, values) => <PalaceRouteEngine spec={spec} values={values} />,
  'neural-network-lab': (spec, values) => <NeuralNetworkEngine spec={spec} values={values} />,
  'algorithmic-invariant': (spec, values) => (
    <AlgorithmicInvariantEngine spec={spec} values={values} />
  ),
};

/** The visual stage for one simulator: the engine its spec names, fed the current parameters. */
export function SimulatorEngine({ spec, values }: { spec: SimulatorSpec; values: EngineValues }) {
  return ENGINES[spec.engine](spec, values);
}
