import assert from 'node:assert/strict';
import test from 'node:test';
import { findWorkspaceDepDrifts } from './check-workspace-deps.mjs';

test('findWorkspaceDepDrifts flags mismatched dependency versions across manifests', () => {
  const drifts = findWorkspaceDepDrifts([
    { label: 'web/package.json', pkg: { dependencies: { '@radix-ui/react-slot': '^1.5.3' } } },
    {
      label: 'packages/design/package.json',
      pkg: { peerDependencies: { '@radix-ui/react-slot': '1.4.0' } },
    },
    { label: 'packages/shared/package.json', pkg: { dependencies: { zod: '3.25.76' } } },
    { label: 'packages/dev-tools/package.json', pkg: { dependencies: { zod: '3.25.76' } } },
  ]);

  assert.deepEqual(drifts, [
    {
      name: '@radix-ui/react-slot',
      specs: {
        '1.4.0': ['packages/design/package.json (peerDependencies)'],
        '^1.5.3': ['web/package.json (dependencies)'],
      },
    },
  ]);
});

test('findWorkspaceDepDrifts skips intentionally ranged peers and local workspace links', () => {
  const drifts = findWorkspaceDepDrifts([
    {
      label: 'web/package.json',
      pkg: { dependencies: { react: '^19.2.0', '@linearbits/sdk': '*' } },
    },
    {
      label: 'packages/design/package.json',
      pkg: { peerDependencies: { react: '^18.3.1 || ^19.0.0' } },
    },
  ]);
  assert.deepEqual(drifts, []);
});
