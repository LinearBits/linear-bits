import { readFileSync } from 'node:fs';

const manifest = JSON.parse(
  readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
);
const required = manifest.engines.node;
if (process.versions.node !== required) {
  console.error(
    `Node ${required} is required for build and release (running ${process.versions.node}). Run nvm use.`,
  );
  process.exitCode = 1;
}
