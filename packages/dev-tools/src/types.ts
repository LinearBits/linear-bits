export interface DevTelemetryEntry {
  readonly id: number;
  readonly ts: string;
  readonly event: string;
  readonly status: string;
  readonly params?: Readonly<Record<string, string>>;
}

export interface DevToolbarProps {
  /** Literal env gate from host so production bundles tree-shake the toolbar away. */
  readonly enabled: boolean;
  readonly appSuite: 'learn' | 'erp' | 'jobs';
  readonly scopeLabel?: string;
  readonly telemetryEntries?: readonly DevTelemetryEntry[];
  readonly flagKeys?: readonly string[];
  readonly flagOverrides?: Readonly<Record<string, boolean>>;
  readonly onToggleFlag?: (key: string, nextValue: boolean | null) => void;
}
