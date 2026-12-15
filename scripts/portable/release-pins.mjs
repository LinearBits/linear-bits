import { execFileSync } from 'node:child_process';

const fullSha = (value) => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);

export function alternateName(name) {
  return name.endsWith('-oss') ? name.slice(0, -4) : `${name}-oss`;
}

export function dependencyPin(pins, name) {
  return pins?.[name] ?? pins?.[alternateName(name)];
}

export function readArchivedRevisions(sourceRoot, workspaceRef) {
  if (!fullSha(workspaceRef)) throw new Error('--workspace-ref requires a full Pad commit SHA');
  try {
    return JSON.parse(
      execFileSync(
        'git',
        ['--no-replace-objects', 'show', `${workspaceRef}:.github/workspace-revisions.json`],
        { cwd: sourceRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      ),
    );
  } catch (error) {
    throw new Error(`Pad ${workspaceRef} does not provide readable workspace revision pins`, {
      cause: error,
    });
  }
}

export function archivedPin(pins, name) {
  const revision = dependencyPin(pins, name);
  if (!fullSha(revision)) throw new Error(`Pad archive has no pinned ${name} commit`);
  return revision;
}

if (import.meta.main) {
  const [root, ref, name] = process.argv.slice(2);
  try {
    console.log(archivedPin(readArchivedRevisions(root, ref), name));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
