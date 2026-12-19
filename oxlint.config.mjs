import { createOxlintConfig } from './packages/oxlint-config/shared.mjs';

export default createOxlintConfig({
  extraIgnores: [
    'web/public/**',
    'web/scripts/data/**',
    'web/server/judge/corpus/**',
    'packages/sdk/api/**',
  ],
});
