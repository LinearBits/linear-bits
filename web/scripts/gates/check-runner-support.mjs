import { loadJudgeArtifacts, validateRunnerSupport } from '../judgeServer.mjs';

const artifacts = await loadJudgeArtifacts();
if (artifacts.supportLoadStatus) {
  throw new Error(`Runner support artifact is ${artifacts.supportLoadStatus}.`);
}
const support = validateRunnerSupport(artifacts.support, artifacts.bundle, artifacts.bundleDigest);
if (support.status !== 'ok') {
  throw new Error(`Runner support artifact is ${support.status}.`);
}
console.log(`Runner support current: ${Object.keys(support.problems).length} certified problems.`);
