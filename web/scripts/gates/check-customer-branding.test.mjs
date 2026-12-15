import test from 'node:test';
import assert from 'node:assert/strict';
import { findDeprecatedBrandLabels, isCustomerRuntimePath } from './check-customer-branding.mjs';

test('rejects deprecated customer product labels', () => {
  const source = 'Linear Bits\nLinear Pad\nLinearBits';
  assert.deepEqual(
    findDeprecatedBrandLabels('web/src/example.tsx', source).map(({ label, line }) => ({
      label,
      line,
    })),
    [
      { label: 'Linear Bits', line: 1 },
      { label: 'Linear Pad', line: 2 },
    ],
  );
});

test('allows only the exact legal entity spelling', () => {
  assert.deepEqual(
    findDeprecatedBrandLabels('web/src/legal.ts', 'Linear Bits LLC operates LinearBits.'),
    [],
  );
  assert.equal(findDeprecatedBrandLabels('web/src/legal.ts', 'Linear Bits Ltd.').length, 1);
  assert.equal(findDeprecatedBrandLabels('web/src/legal.ts', 'Linear Bits LLCx').length, 1);
  assert.equal(findDeprecatedBrandLabels('web/src/legal.ts', 'NotLinear Bits LLC').length, 1);
});

test('excludes tests, generated artifacts, frozen migrations, and internal storage identifiers', () => {
  assert.equal(isCustomerRuntimePath('web/scripts/gates/check-customer-branding.test.mjs'), false);
  assert.equal(isCustomerRuntimePath('web/scripts/gates/check-customer-branding.mjs'), false);
  assert.equal(isCustomerRuntimePath('web/src/example.test.tsx'), false);
  assert.equal(isCustomerRuntimePath('web/src/generated/catalog.ts'), false);
  assert.equal(isCustomerRuntimePath('web/public/sitemap.xml'), false);
  assert.equal(isCustomerRuntimePath('backend/db/migrations/131_legal_pages.sql'), false);
  assert.equal(
    isCustomerRuntimePath('packages/shared/src/storage/migrateBrandNamespace.ts'),
    false,
  );
});
