type AdminEnvironmentId = 'local' | 'dev' | 'staging' | 'preview' | 'production';

export type AdminEnvironment = {
  id: AdminEnvironmentId;
  label: string;
  /** Short form for the collapsed rail. */
  short: string;
  /** Production is the one an operator must never mistake for a sandbox. */
  tone: 'muted' | 'warn' | 'bad';
};

const ENVIRONMENTS: Record<AdminEnvironmentId, AdminEnvironment> = {
  local: { id: 'local', label: 'Local', short: 'Loc', tone: 'muted' },
  dev: { id: 'dev', label: 'Dev', short: 'Dev', tone: 'warn' },
  staging: { id: 'staging', label: 'Staging', short: 'Stg', tone: 'warn' },
  preview: { id: 'preview', label: 'Preview', short: 'Pre', tone: 'warn' },
  production: { id: 'production', label: 'Production', short: 'Prod', tone: 'bad' },
};

/** Which deployment the console is talking to, judged from the page's hostname. */
export function resolveAdminEnvironment(hostname: string): AdminEnvironment {
  const host = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
  if (
    host === '' ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.startsWith('127.')
  ) {
    return ENVIRONMENTS.local;
  }
  if (host.includes('staging')) return ENVIRONMENTS.staging;
  if (host.includes('preview')) return ENVIRONMENTS.preview;
  if (host.includes('dev')) return ENVIRONMENTS.dev;
  return ENVIRONMENTS.production;
}

export function currentAdminEnvironment(): AdminEnvironment {
  try {
    return resolveAdminEnvironment(window.location.hostname);
  } catch {
    return ENVIRONMENTS.production;
  }
}

export const adminEnvironmentToneClass: Record<AdminEnvironment['tone'], string> = {
  muted: 'border-edge bg-panel2 text-ink3',
  warn: 'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
  bad: 'border-[color:color-mix(in_srgb,var(--bad)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_14%,transparent)] text-bad',
};
