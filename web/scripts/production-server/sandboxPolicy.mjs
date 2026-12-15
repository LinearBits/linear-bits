/**
 * What the app asks of the Piston sandbox, shared by the Run proxy and the judge:
 * the exact runtime each language runs on, how many executions the sandbox host
 * can take at once, and how Piston's own failure statuses are read.
 */
import { availableParallelism } from 'node:os';
import { boundedInteger } from './shared.mjs';

/**
 * linear-services/piston/runtime-versions.env, pinned per request so a second
 * installed version can never be picked by `*`. sandboxPolicy.test.mjs keeps the two
 * in step.
 */
export const PISTON_RUNTIME_VERSIONS = Object.freeze({
  go: '1.16.2',
  java: '15.0.2',
  python: '3.12.0',
  typescript: '5.0.3',
});

/** The version string for an execute request; `*` only when an operator turned pinning off. */
export function pistonRuntimeVersion(language, env = {}) {
  if (String(env.CODE_RUNNER_PIN_RUNTIME_VERSIONS ?? '').trim() === 'false') return '*';
  return Object.hasOwn(PISTON_RUNTIME_VERSIONS, language) ? PISTON_RUNTIME_VERSIONS[language] : '*';
}

/**
 * Executions the sandbox host runs at once. Piston runs every job on the same
 * vCPUs and each compile may take 512 MiB, so more parallel jobs than vCPUs only
 * turns CPU contention into timeouts and OOM kills that look like learner errors.
 * CODE_RUNNER_VCPUS is the Piston host's count (the Linode plan, not this
 * container's); CODE_RUNNER_MAX_CONCURRENT still overrides it.
 */
export function sandboxConcurrency(env = {}) {
  const vcpus = boundedInteger(env.CODE_RUNNER_VCPUS, 2, 1, 64);
  return boundedInteger(env.CODE_RUNNER_MAX_CONCURRENT, vcpus, 1, 32);
}

/** This process's own parallelism, for operators comparing it with the sandbox's. */
export function localParallelism() {
  return availableParallelism();
}

/**
 * Piston stage statuses (`compile.status` / `run.status`): RE runtime error,
 * SG killed by a signal, TO time limit, OL / EL stdout / stderr cap, XX internal.
 * A stage with no status is an older Piston; its signal alone decides.
 */
export function classifyPistonStage(stage) {
  if (!stage || typeof stage !== 'object') return 'infrastructure';
  const status = typeof stage.status === 'string' ? stage.status.toUpperCase() : '';
  const signal = typeof stage.signal === 'string' ? stage.signal.toUpperCase() : '';
  if (status === 'XX') return 'infrastructure';
  if (status === 'OL' || status === 'EL') return 'output-limit';
  if (status === 'TO') return 'timeout';
  // SIGKILL without a time-limit status is the memory cgroup (or the host)
  // killing the job: Piston reports OOM that way.
  if (status === 'SG') return signal === 'SIGKILL' ? 'resource-kill' : 'crash';
  if (!status && signal) return signal === 'SIGKILL' ? 'timeout' : 'crash';
  if (stage.code !== 0 && stage.code !== null && stage.code !== undefined) return 'nonzero-exit';
  if (stage.code === null && !signal) return 'infrastructure';
  return 'ok';
}
