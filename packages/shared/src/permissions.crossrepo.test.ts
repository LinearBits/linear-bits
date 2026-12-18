/**
 * Grantable admin module IDs must match the backend.
 *
 * The access grid is rendered from ADMIN_MODULE_CATALOG. Go unlocks those ticks
 * from AdminModuleIDs in the Learn API (`backend/internal/platform/identitykit/roles.go`). A module on one side only would
 * show a checkbox that grants nothing, or gate a route nobody can be given.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ADMIN_MODULE_IDS } from './permissions';

const ROLES_GO = new URL(
  '../../../backend/internal/platform/identitykit/roles.go',
  import.meta.url,
);

function goAdminModuleIDs(src: string): string[] {
  const constants = new Map<string, string>();
  for (const match of src.matchAll(/^\s+(Module\w+)\s+=\s+"([^"]+)"/gm)) {
    constants.set(match[1], match[2]);
  }
  const block = src.match(/var AdminModuleIDs = \[\]string\{([^}]+)\}/);
  if (!block) {
    throw new Error('AdminModuleIDs slice not found in roles.go');
  }
  return [...block[1].matchAll(/Module\w+/g)].map((match) => {
    const id = constants.get(match[0]);
    if (!id) {
      throw new Error(`${match[0]} is listed in AdminModuleIDs but has no string constant`);
    }
    return id;
  });
}

describe('admin module catalog and Go AdminModuleIDs', () => {
  it('matches the Go API in the host checkout', () => {
    const goIds = goAdminModuleIDs(readFileSync(ROLES_GO, 'utf8'));
    expect([...goIds].sort()).toEqual([...ADMIN_MODULE_IDS].sort());
  });
});
