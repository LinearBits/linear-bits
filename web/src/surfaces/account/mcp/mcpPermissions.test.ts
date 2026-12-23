import { describe, expect, it } from 'vitest';
import { buildClientSetups, permissionChoices } from './mcpPermissions';

const MCP_URL = 'https://linearbits.com/api/mcp';

describe('buildClientSetups', () => {
  it('keeps every block pasteable as it stands', () => {
    for (const setup of [
      ...buildClientSetups(MCP_URL),
      ...buildClientSetups(MCP_URL, 'lb_pat_x'),
    ]) {
      for (const block of setup.blocks ?? []) {
        expect(block.code, `${setup.id}: ${block.label}`).not.toMatch(/^#/m);
        if (block.label.endsWith('.json')) expect(() => JSON.parse(block.code)).not.toThrow();
      }
    }
  });

  it('adds a token only when one was just created', () => {
    expect(JSON.stringify(buildClientSetups(MCP_URL))).not.toMatch(/Bearer|YOUR_/);
    const withToken = buildClientSetups(MCP_URL, 'lb_pat_x');
    for (const id of [
      'cursor',
      'vscode',
      'gemini-cli',
      'antigravity',
      'windsurf',
      'zed',
      'cline',
      'all',
    ]) {
      expect(JSON.stringify(withToken.find((s) => s.id === id)), id).toContain('lb_pat_x');
    }
  });

  it('supports profile:read and makes erp:write imply erp:read', () => {
    const res = permissionChoices('profile:read erp:write');
    expect(res).not.toBeNull();
    expect(res?.choices.map((c) => c.scope)).toEqual(['profile:read', 'erp:read', 'erp:write']);
    expect(res?.unavailable).toEqual([]);
  });
});
