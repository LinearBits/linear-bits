import { SqlSandboxPanel, type SqlSandboxPanelProps } from '@/components/shared/SqlSandboxPanel';

export type SqlSandboxPageProps = SqlSandboxPanelProps;

export function SqlSandboxPage(props: SqlSandboxPageProps) {
  return <SqlSandboxPanel {...props} />;
}
