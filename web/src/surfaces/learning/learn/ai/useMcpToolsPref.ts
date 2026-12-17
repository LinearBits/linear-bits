import { useCallback, useState } from 'react';

const MCP_TOOLS_STORAGE_KEY = 'linearbits:ai-coach:mcp-tools:v1';

export function useMcpToolsPref(): readonly [boolean, (next: boolean) => void] {
  const [useMcpTools, setUseMcpToolsState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(MCP_TOOLS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const setUseMcpTools = useCallback((next: boolean) => {
    setUseMcpToolsState(next);
    try {
      window.localStorage.setItem(MCP_TOOLS_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage quota / private mode failures.
    }
  }, []);
  return [useMcpTools, setUseMcpTools] as const;
}
