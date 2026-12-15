import type { ProblemDojoBriefSeed, ProblemDojoDefinitionSeed } from './buildProblemDojoDefinition';
import type { ProblemDojoTrainingModel } from './problemDojoTraining';

export interface ProblemDojoSeedBrief extends ProblemDojoBriefSeed {
  caseNotes?: readonly string[];
}

export interface ProblemDojoSeed extends Omit<ProblemDojoDefinitionSeed, 'training'> {
  training: ProblemDojoTrainingModel;
  brief?: ProblemDojoSeedBrief;
}

export type ProblemDojoSeedShard = Readonly<Record<string, ProblemDojoSeed>>;
