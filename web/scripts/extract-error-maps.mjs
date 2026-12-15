import { mkdir, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function extractErrorMaps(dist, destination, release) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$/.test(release))
    throw new Error('A valid build release is required for private error maps.');
  const output = path.join(destination, release);
  await mkdir(output, { recursive: true });
  const assets = [];
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(absolute);
      else if (entry.name.endsWith('.js.map')) {
        await rename(absolute, path.join(output, entry.name));
        assets.push(entry.name);
      }
    }
  }
  await walk(dist);
  await writeFile(path.join(output, 'manifest.json'), JSON.stringify({ release, assets }, null, 2));
  return assets.length;
}

if (import.meta.main) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { loadEnv } = await import('vite');
  const env = { ...loadEnv('production', root, 'VITE_'), ...process.env };
  console.log(
    `Extracted ${await extractErrorMaps(path.join(root, 'dist'), path.join(root, '.private-error-maps'), env.VITE_BUILD_ID || 'local')} private error maps.`,
  );
}
