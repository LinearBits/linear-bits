import { lstat, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

async function filesUnder(target, excluded, out) {
  const resolved = path.resolve(target);
  if (excluded.has(resolved)) return;
  let stat;
  try {
    stat = await lstat(resolved);
  } catch (error) {
    if (error?.code === 'ENOENT') return;
    throw error;
  }
  if (stat.isSymbolicLink()) return;
  if (stat.isFile()) {
    out.push(resolved);
    return;
  }
  if (!stat.isDirectory()) return;
  for (const entry of await readdir(resolved)) {
    await filesUnder(path.join(resolved, entry), excluded, out);
  }
}

export async function findSecretLeaks({ secrets, targets, excluded = [] }) {
  const sentinels = [
    ...new Set(secrets.filter((value) => typeof value === 'string' && value.length >= 8)),
  ];
  if (!sentinels.length) throw new Error('secret leak scan requires at least one sentinel');
  if (!targets.length) throw new Error('secret leak scan requires at least one target');
  const files = [];
  const excludedPaths = new Set(excluded.map((entry) => path.resolve(entry)));
  for (const target of targets) await filesUnder(target, excludedPaths, files);
  const leaks = [];
  for (const file of files) {
    const content = await readFile(file);
    if (sentinels.some((value) => content.includes(Buffer.from(value)))) leaks.push(file);
  }
  return { filesScanned: files.length, leaks };
}
