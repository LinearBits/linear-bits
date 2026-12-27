import { safeLocal } from '@/lib/persistence/safeStorage';
import { useCallback, useState } from 'react';

const MCP_TOOLS_STORAGE_KEY = 'linearbits:ai-coach:mcp-tools:v1';

export function useMcpToolsPref(): readonly [boolean, (next: boolean) => void] {
  const [useMcpTools, setUseMcpToolsState] = useState<boolean>(
    () => safeLocal.getItem(MCP_TOOLS_STORAGE_KEY) !== '0',
  );
  const setUseMcpTools = useCallback((next: boolean) => {
    setUseMcpToolsState(next);
    safeLocal.setItem(MCP_TOOLS_STORAGE_KEY, next ? '1' : '0');
  }, []);
  return [useMcpTools, setUseMcpTools] as const;
}
