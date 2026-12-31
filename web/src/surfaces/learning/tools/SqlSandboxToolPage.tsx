import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { SqlSandboxPanel } from '@/components/shared/SqlSandboxPanel';
import { useWorkspaceNavigation } from '@/store/workspace';

export function SqlSandboxToolPage() {
  useDocumentTitle('SQL Analytics Sandbox (DuckDB-Wasm)');
  const { goHome } = useWorkspaceNavigation();
  return <SqlSandboxPanel onBack={goHome} backLabel="Home" />;
}
