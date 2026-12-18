import { isAllowedGoSkip } from '../goTestSkipAllowlist.mjs';

// A skip reason that names a file under the workspace (the folder holding
// linear-bits and its sibling repositories) spells that root as <workspace>,
// so one exact allowlist entry matches every checkout location.
function replaceWorkspaceRoots(reason, workspaceRoots) {
  let result = reason;
  for (const root of workspaceRoots) {
    if (root) result = result.split(`${root.replace(/\/+$/, '')}/`).join('<workspace>/');
  }
  return result;
}

export function normalizeGoSkipReason(output, { workspaceRoots = [] } = {}) {
  const lines = String(output)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^(?:=== RUN|=== PAUSE|=== CONT|--- SKIP:)/.test(line));

  const skipLines = lines.filter((line) => /^\S+\.go:\d+(?::\d+)?:/.test(line));
  const targetLines = skipLines.length > 0 ? skipLines : lines;

  return replaceWorkspaceRoots(
    targetLines
      .map((line) => line.replace(/^\S+\.go:\d+(?::\d+)?:\s*/, '').replace(/\s+/g, ' '))
      .join('\n'),
    workspaceRoots,
  );
}

const maxOutputChars = 64 * 1024;
const maxPendingBuilds = 32;
const terminalActions = new Set(['pass', 'fail', 'skip']);

class OutputTail {
  #text = '';
  #truncated = false;

  get text() {
    return this.#text.slice(-maxOutputChars);
  }

  get truncated() {
    return this.#truncated || this.#text.length > maxOutputChars;
  }

  append(text, truncated = false) {
    const nextLength = this.#text.length + text.length;
    this.#truncated ||= truncated || nextLength > maxOutputChars;
    if (text.length >= maxOutputChars || nextLength > 2 * maxOutputChars) {
      const remaining = maxOutputChars - text.length;
      this.#text = remaining > 0 ? this.#text.slice(-remaining) : '';
    }
    this.#text += text.slice(-maxOutputChars);
  }
}

export class GoTestAudit {
  #mode;
  #maxFailureLines;
  #packages = new Map();
  #builds = new Map();
  #events = 0;
  #completedTests = 0;
  #completedPackages = 0;
  #passed = 0;
  #skipped = 0;
  #unexpected = 0;
  #failures = 0;
  #workspaceRoots;

  constructor(mode, { maxFailureLines = 80, workspaceRoots = [] } = {}) {
    if (mode !== 'hermetic' && mode !== 'integration') {
      throw new Error(`unknown Go test audit mode ${mode}`);
    }
    this.#mode = mode;
    this.#maxFailureLines = maxFailureLines;
    this.#workspaceRoots = workspaceRoots;
  }

  readLine(line) {
    if (!line.trim()) return;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      throw new Error('Go test JSON stream contains a malformed event');
    }
    if (typeof event?.Action !== 'string' || !event.Action) {
      throw new Error('Go test JSON stream contains a malformed event');
    }
    this.#events += 1;

    if (event.Action === 'build-output' || event.Action === 'build-fail') {
      return this.#readBuildEvent(event);
    }

    const packageName = event.Package ?? '';
    let state = this.#packages.get(packageName);
    if (terminalActions.has(event.Action) && !event.Test) {
      this.#completedPackages += 1;
      this.#packages.delete(packageName);
      if (event.Action === 'fail') {
        const output = new OutputTail();
        if (state) {
          for (const activeTest of state.tests.values()) {
            output.append(activeTest.output.text, activeTest.output.truncated);
          }
          output.append(state.output.text, state.output.truncated);
        }
        return this.#failure(packageName, '', output);
      }
      return;
    }
    if (!state) {
      state = { output: new OutputTail(), tests: new Map() };
      this.#packages.set(packageName, state);
    }

    if (!event.Test) {
      if (event.Action === 'output' && typeof event.Output === 'string') {
        state.output.append(event.Output);
      }
      return;
    }
    return this.#readTestEvent(packageName, state.tests, event);
  }

  #readBuildEvent(event) {
    const packageID = event.ImportPath ?? '';
    const output = this.#builds.get(packageID) ?? new OutputTail();
    this.#builds.delete(packageID);
    if (event.Action === 'build-fail') return this.#failure(packageID, '', output);
    if (typeof event.Output !== 'string') return;

    output.append(event.Output);
    this.#builds.set(packageID, output);
    if (this.#builds.size > maxPendingBuilds) this.#builds.delete(this.#builds.keys().next().value);
  }

  #readTestEvent(packageName, tests, event) {
    const name = event.Test;
    if (event.Action === 'run') {
      tests.set(name, { ran: true, output: new OutputTail() });
      return;
    }
    const current = tests.get(name) ?? { ran: false, output: new OutputTail() };
    if (event.Action === 'output' && typeof event.Output === 'string') {
      current.output.append(event.Output);
      tests.set(name, current);
      return;
    }
    if (event.Action === 'bench') tests.delete(name);
    if (!terminalActions.has(event.Action)) return;

    tests.delete(name);
    this.#completedTests += 1;
    if (event.Action === 'pass') {
      this.#passed += 1;
      return;
    }
    if (event.Action === 'fail') return this.#failure(packageName, name, current.output);

    const { text, truncated } = current.output;
    const reason = truncated
      ? 'test output exceeded the audit limit'
      : normalizeGoSkipReason(text, { workspaceRoots: this.#workspaceRoots });
    const authentic = current.ran && text.includes(`--- SKIP: ${name} `);
    const allowed =
      authentic && !truncated && isAllowedGoSkip(this.#mode, packageName, name, reason);
    this.#skipped += 1;
    if (!allowed) this.#unexpected += 1;
    return { kind: 'skip', package: packageName, test: name, reason, authentic, allowed };
  }

  #failure(packageName, test, output = new OutputTail()) {
    this.#failures += 1;
    const heading = `FAIL ${packageName}${test ? ` ${test}` : ''}`;
    const text = output.text.trimEnd();
    const lines = text ? text.split(/\r?\n/) : [];
    const truncated = output.truncated || lines.length > this.#maxFailureLines;
    const diagnostics = [heading];
    if (truncated) diagnostics.push('[earlier output omitted]');
    diagnostics.push(...lines.slice(-this.#maxFailureLines));
    return {
      kind: 'failure',
      message: diagnostics.join('\n'),
    };
  }

  progress() {
    const active = this.#packages.keys();
    return {
      activePackages: this.#packages.size,
      activeSample: [active.next().value, active.next().value, active.next().value].filter(Boolean),
      completedPackages: this.#completedPackages,
      completedTests: this.#completedTests,
      failures: this.#failures,
    };
  }

  finish() {
    this.#packages.clear();
    this.#builds.clear();
    if (this.#events === 0) throw new Error('Go test JSON stream is empty');
    if (this.#completedTests === 0) throw new Error('Go test JSON stream completed zero tests');
    return { passed: this.#passed, skipped: this.#skipped, unexpected: this.#unexpected };
  }
}
