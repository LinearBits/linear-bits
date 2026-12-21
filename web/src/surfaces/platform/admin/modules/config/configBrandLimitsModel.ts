export type RuntimeLimitDef = {
  key: string;
  group: string;
  label: string;
  description: string;
  unit: string;
  default: number;
  min: number;
  max: number;
};

export const BRAND_KEYS = ['brand.contactEmail', 'brand.authorName'] as const;
export const LIMITS_PREFIX = 'limits.';
export const isBrandKey = (key: string) => (BRAND_KEYS as readonly string[]).includes(key);
export const isLimitKey = (key: string) => key.startsWith(LIMITS_PREFIX);

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function brandConfigError(form: {
  brandContactEmail: string;
  brandAuthorName: string;
}): string {
  const email = form.brandContactEmail.trim();
  if (email && (email.length > 254 || !SIMPLE_EMAIL_RE.test(email))) {
    return 'Support email must be a plain email address.';
  }
  if (form.brandAuthorName.trim().length > 120) {
    return 'Author name must be at most 120 characters.';
  }
  return '';
}

export function runtimeLimitsError(
  limits: Readonly<Record<string, number>>,
  defs: readonly RuntimeLimitDef[],
): string {
  for (const def of defs) {
    const value = limits[def.key] ?? def.default;
    if (!Number.isInteger(value) || value < def.min || value > def.max) {
      return `${def.label} must be an integer between ${def.min} and ${def.max}.`;
    }
  }
  return '';
}

export function hydrateLimitsMap(
  defs: readonly RuntimeLimitDef[] | undefined,
  stored: Readonly<Record<string, number>> | undefined,
): Record<string, number> {
  const limits: Record<string, number> = {};
  for (const def of defs ?? []) {
    const raw = stored?.[def.key];
    limits[def.key] = typeof raw === 'number' && Number.isFinite(raw) ? raw : def.default;
  }
  return limits;
}

export function restoreLimitsFromDraft(
  prev: Readonly<Record<string, number>>,
  draftLimits: Readonly<Record<string, number>>,
  keys: ReadonlySet<string>,
): Record<string, number> {
  const next = { ...prev };
  for (const key of keys) {
    if (!isLimitKey(key)) continue;
    const name = key.slice(LIMITS_PREFIX.length);
    if (draftLimits[name] !== undefined) next[name] = draftLimits[name];
  }
  return next;
}

export function resolveConfigBlockedReason(opts: {
  readOnly: boolean;
  loading: boolean;
  loadError: string;
  conflictBlocksSave: boolean;
  dirty: boolean;
  canSave: boolean;
  saving: boolean;
  legalError: string;
  bannerError: string;
  brandError: string;
  limitsError: string;
}): string {
  if (opts.readOnly && !opts.loading && !opts.loadError) {
    return 'Saving needs manage access to the Config module.';
  }
  if (opts.conflictBlocksSave) {
    return 'The stored config changed — reload the latest before saving again.';
  }
  if (!opts.dirty || opts.canSave || opts.saving || opts.loading || opts.loadError) return '';
  if (opts.legalError) return `Legal terms: ${opts.legalError}`;
  if (opts.bannerError) return `Announcement banner: ${opts.bannerError}`;
  if (opts.brandError) return `Brand & contact: ${opts.brandError}`;
  if (opts.limitsError) return `Operational limits: ${opts.limitsError}`;
  return 'Hero slug does not resolve — clear it or pick a published page.';
}
