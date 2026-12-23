import {
  AlertTriangleIcon,
  BriefcaseIcon,
  Code2Icon,
  EyeIcon,
  FlagIcon,
  GlobeIcon,
  LayoutIcon,
  MailIcon,
  MegaphoneIcon,
  ScaleIcon,
  SlidersHorizontalIcon,
} from 'lucide-react';
import { type SiteConfig } from '@linearbits/shared/api/usersApi';
import { type AdminChannelDef, type AdminLayoutPreset } from '@admin/shell/console';
import {
  hydrateLimitsMap,
  isBrandKey,
  isLimitKey,
  LIMITS_PREFIX,
  type RuntimeLimitDef,
} from './configBrandLimitsModel';
export {
  brandConfigError,
  isBrandKey,
  isLimitKey,
  LIMITS_PREFIX,
  runtimeLimitsError,
  type RuntimeLimitDef,
} from './configBrandLimitsModel';

/**
 * Keep in lockstep with `useMaintenanceMode` in
 * `src/platform/config/useSiteConfigFeatures.ts` — the preview must read exactly
 * what the learner banner ships, or an operator who enables maintenance without
 * typing a message is shown a string that never appears on the site.
 */
export const MAINTENANCE_FALLBACK_MESSAGE = 'LinearBits is temporarily unavailable.';

export const HERO_SLUG_KEY = 'homeHeroPageSlug';

export type AnnouncementBannerTone = 'info' | 'warning' | 'success';
export const BANNER_TONES: readonly AnnouncementBannerTone[] = ['info', 'warning', 'success'];
/**
 * Mirror the site-config validator in Go (`announcement.message` ≤ 500,
 * `maintenance.message` ≤ 500, `announcement.id` ≤ 64, `legalTerms.version`
 * ≤ 40, both links ≤ 300).
 */
export const BANNER_MESSAGE_MAX = 500;
export const MAINTENANCE_MESSAGE_MAX = 500;
export const BANNER_ID_MAX = 64;
export const LEGAL_VERSION_MAX = 40;
export const URL_MAX = 300;

/**
 * The two documents this module writes besides layout and maintenance. The
 * shared `SiteConfig` type carries only the keys the learner app reads; the
 * console's view of them is wider and is validated to exactly these keys.
 */
type LegalTermsConfig = { version?: string; url?: string; effectiveAt?: string };
type AnnouncementBannerConfig = {
  enabled?: boolean;
  id?: string;
  message?: string;
  href?: string;
  tone?: AnnouncementBannerTone | string;
  dismissible?: boolean;
};
export type ConsoleSiteConfig = SiteConfig & {
  legalTerms?: LegalTermsConfig;
  announcement?: AnnouncementBannerConfig;
  brand?: { contactEmail?: string; authorName?: string };
  limits?: Record<string, number>;
  limitDefs?: readonly RuntimeLimitDef[];
};

/** Languages official solutions are published in; Site Config picks the free ones. */
export const SOLUTION_LANGUAGES = [
  { id: 'go', label: 'Go' },
  { id: 'python', label: 'Python' },
  { id: 'java', label: 'Java' },
  { id: 'typescript', label: 'TypeScript' },
] as const;

/** The id shape the server accepts (`validateFreeSolutionLanguagesPatch`). */
const LANGUAGE_ID = /^[a-z][a-z0-9+#]{0,19}$/;

/** What the server makes free when nothing is stored (`defaultFreeSolutionLanguages`). */
export const DEFAULT_FREE_LANGUAGES: readonly string[] = ['python'];

/**
 * The stored list, lowercased and de-duplicated, keeping only ids the server
 * would accept again (a stray one would make every later save a 400); the
 * server default when nothing usable is stored.
 */
function normalizeLanguages(raw: unknown): string[] {
  const out: string[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    if (typeof item !== 'string') continue;
    const id = item.trim().toLowerCase();
    if (LANGUAGE_ID.test(id) && !out.includes(id)) out.push(id);
  }
  return out.length ? out : [...DEFAULT_FREE_LANGUAGES];
}

export function languageList(ids: readonly string[]): string {
  if (!ids.length) return 'none';
  return ids.map((id) => SOLUTION_LANGUAGES.find((l) => l.id === id)?.label ?? id).join(', ');
}

export type ConfigFormState = {
  heroSlug: string;
  maintenanceEnabled: boolean;
  maintenanceMessage: string;
  legalVersion: string;
  legalUrl: string;
  /** `datetime-local` text; RFC 3339 only on the wire. */
  legalEffectiveAt: string;
  bannerEnabled: boolean;
  bannerId: string;
  bannerMessage: string;
  bannerHref: string;
  bannerTone: AnnouncementBannerTone;
  bannerDismissible: boolean;
  /** Lowercase solution language ids every viewer reads (the rest are Pro). */
  freeSolutionLanguages: string[];
  brandContactEmail: string;
  brandAuthorName: string;
  limits: Record<string, number>;
};

export function parseBannerTone(value: unknown): AnnouncementBannerTone {
  return value === 'warning' || value === 'success' ? value : 'info';
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** RFC 3339 → the local `YYYY-MM-DDTHH:mm` a `datetime-local` input shows. */
export function rfc3339ToLocalInput(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** `datetime-local` text → RFC 3339 (UTC), or '' when empty or unparseable. */
export function localInputToRfc3339(local: string): string {
  if (!local.trim()) return '';
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

/** `first-words-of-message-YYYYMMDD-HHmm`: a stable, readable banner id. */
export function bannerIdFor(message: string, now = new Date()): string {
  const slug = message
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5)
    .join('-')
    .replace(/[^a-z0-9-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}`;
  return slug ? `${slug}-${stamp}` : `banner-${stamp}`;
}

/**
 * The server's link rule for `legalTerms.url` and `announcement.href`: an
 * `https://` address or a site path. A path must start with one `/` — `//host`
 * is a protocol-relative address and `/\host` is read the same way by
 * browsers — and `http://` is refused rather than silently upgraded. The
 * scheme is matched case-sensitively, exactly as the server does: `HTTPS://`
 * would pass here and be refused there.
 */
export function isSiteLink(value: string): boolean {
  if (value.length > URL_MAX) return false;
  if (value.startsWith('/')) {
    if (value.startsWith('//') || value.startsWith('/\\')) return false;
    return goParsesSitePath(value);
  }
  if (!value.startsWith('https://')) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

const BAD_PERCENT_ESCAPE = /%(?![0-9a-fA-F]{2})/;

/**
 * The server also requires a site path to pass Go's `url.Parse`, which refuses
 * control characters anywhere and a `%` that does not start a two-digit hex
 * escape in the path or the fragment (the query is not checked).
 */
function goParsesSitePath(value: string): boolean {
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code < 0x20 || code === 0x7f) return false;
  }
  const hashAt = value.indexOf('#');
  const beforeFragment = hashAt < 0 ? value : value.slice(0, hashAt);
  const fragment = hashAt < 0 ? '' : value.slice(hashAt + 1);
  const queryAt = beforeFragment.indexOf('?');
  const path = queryAt < 0 ? beforeFragment : beforeFragment.slice(0, queryAt);
  return !BAD_PERCENT_ESCAPE.test(path) && !BAD_PERCENT_ESCAPE.test(fragment);
}

const LINK_RULE = 'an https:// address or a path starting with / (not // or /\\)';

/**
 * Legal: the server requires a version whenever the section is sent, so a
 * dirty section with an empty version is refused here instead of sending
 * `version: ""`. The URL may be relative (`/terms`).
 */
export function legalTermsError(
  form: Pick<ConfigFormState, 'legalVersion' | 'legalUrl' | 'legalEffectiveAt'>,
  /** Whether any legal field moved; a clean, empty section is not an error. */
  dirty = Boolean(form.legalUrl.trim() || form.legalEffectiveAt.trim()),
): string {
  const version = form.legalVersion.trim();
  if (!version && dirty) return 'Version is required.';
  if (version.length > LEGAL_VERSION_MAX)
    return `Version is longer than ${LEGAL_VERSION_MAX} characters.`;
  const url = form.legalUrl.trim();
  if (url && !isSiteLink(url)) {
    return url.length > URL_MAX
      ? `URL is longer than ${URL_MAX} characters.`
      : `URL must be ${LINK_RULE}.`;
  }
  if (form.legalEffectiveAt.trim() && !localInputToRfc3339(form.legalEffectiveAt)) {
    return 'Effective date is not a valid date and time.';
  }
  return '';
}

/** Banner: a message under the limit, a slug-like id, and a usable link. */
export function announcementBannerError(
  form: Pick<
    ConfigFormState,
    'bannerEnabled' | 'bannerId' | 'bannerMessage' | 'bannerHref' | 'bannerDismissible'
  >,
): string {
  const message = form.bannerMessage.trim();
  if (message.length > BANNER_MESSAGE_MAX) {
    return `Message is longer than ${BANNER_MESSAGE_MAX} characters.`;
  }
  if (form.bannerEnabled && !message) return 'An enabled banner needs a message.';
  const id = form.bannerId.trim();
  if (message && !id) return 'The banner needs an id.';
  if (id && id.length > BANNER_ID_MAX) return `Id is longer than ${BANNER_ID_MAX} characters.`;
  if (id && !/^[a-z0-9][a-z0-9_-]*$/i.test(id)) {
    return 'Id may only hold letters, digits, dashes and underscores.';
  }
  const href = form.bannerHref.trim();
  if (href && !isSiteLink(href)) {
    return href.length > URL_MAX
      ? `Link is longer than ${URL_MAX} characters.`
      : `Link must be ${LINK_RULE}.`;
  }
  return '';
}

/** One field the operator moved, rendered in the preview and the confirm. */
export type ConfigChange = { key: string; label: string; from: string; to: string };

/**
 * The admin read carries the stored document's content hash; a save echoes it
 * as `expectedVersion` and the server answers 409 when someone saved between.
 */
export type VersionedSiteConfig = ConsoleSiteConfig & { configVersion?: string };

/** A save refused because the stored config moved on; the draft is kept here. */
export type SaveConflict = { draft: ConfigFormState; changes: ConfigChange[]; reloaded: boolean };

export function hydrateConfig(config: ConsoleSiteConfig): ConfigFormState {
  const legal = config.legalTerms ?? {};
  const banner = config.announcement ?? {};
  const brand = config.brand ?? {};
  const limits = hydrateLimitsMap(config.limitDefs, config.limits);
  return {
    heroSlug: config.homeHeroPageSlug ?? '',
    maintenanceEnabled: Boolean(config.maintenance?.enabled),
    maintenanceMessage: config.maintenance?.message ?? '',
    legalVersion: legal.version ?? '',
    legalUrl: legal.url ?? '',
    legalEffectiveAt: rfc3339ToLocalInput(legal.effectiveAt),
    bannerEnabled: Boolean(banner.enabled),
    bannerId: banner.id ?? '',
    bannerMessage: banner.message ?? '',
    bannerHref: banner.href ?? '',
    bannerTone: parseBannerTone(banner.tone),
    bannerDismissible: banner.dismissible !== false,
    freeSolutionLanguages: normalizeLanguages(config.freeSolutionLanguages),
    brandContactEmail: brand.contactEmail ?? '',
    brandAuthorName: brand.authorName ?? '',
    limits,
  };
}

const LEGAL_KEYS = ['legalTerms.version', 'legalTerms.url', 'legalTerms.effectiveAt'] as const;
const BANNER_KEYS = [
  'announcement.enabled',
  'announcement.id',
  'announcement.message',
  'announcement.href',
  'announcement.tone',
  'announcement.dismissible',
] as const;
export const SOLUTION_LANGUAGES_KEY = 'freeSolutionLanguages';
export const isLegalKey = (key: string) => (LEGAL_KEYS as readonly string[]).includes(key);
export const isBannerKey = (key: string) => (BANNER_KEYS as readonly string[]).includes(key);

const onOff = (value: boolean) => (value ? 'on' : 'off');

export function configChanges(baseline: ConfigFormState, form: ConfigFormState): ConfigChange[] {
  const out: ConfigChange[] = [];
  if (form.maintenanceEnabled !== baseline.maintenanceEnabled) {
    out.push({
      key: 'maintenance.enabled',
      label: 'Maintenance banner',
      from: onOff(baseline.maintenanceEnabled),
      to: onOff(form.maintenanceEnabled),
    });
  }
  if (form.maintenanceMessage !== baseline.maintenanceMessage) {
    out.push({
      key: 'maintenance.message',
      label: 'Maintenance message',
      from: baseline.maintenanceMessage || '—',
      to: form.maintenanceMessage || '—',
    });
  }
  if (form.heroSlug !== baseline.heroSlug) {
    out.push({
      key: HERO_SLUG_KEY,
      label: 'Home hero page slug',
      from: baseline.heroSlug || '—',
      to: form.heroSlug || '—',
    });
  }
  const text = (key: string, label: string, from: string, to: string) => {
    if (from !== to) out.push({ key, label, from: from || '—', to: to || '—' });
  };
  text('legalTerms.version', 'Terms version', baseline.legalVersion, form.legalVersion);
  text('legalTerms.url', 'Terms URL', baseline.legalUrl, form.legalUrl);
  text(
    'legalTerms.effectiveAt',
    'Terms effective at',
    localInputToRfc3339(baseline.legalEffectiveAt),
    localInputToRfc3339(form.legalEffectiveAt),
  );
  if (form.bannerEnabled !== baseline.bannerEnabled) {
    out.push({
      key: 'announcement.enabled',
      label: 'Announcement banner',
      from: onOff(baseline.bannerEnabled),
      to: onOff(form.bannerEnabled),
    });
  }
  text('announcement.id', 'Banner id', baseline.bannerId, form.bannerId);
  text('announcement.message', 'Banner message', baseline.bannerMessage, form.bannerMessage);
  text('announcement.href', 'Banner link', baseline.bannerHref, form.bannerHref);
  text('announcement.tone', 'Banner tone', baseline.bannerTone, form.bannerTone);
  if (form.bannerDismissible !== baseline.bannerDismissible) {
    out.push({
      key: 'announcement.dismissible',
      label: 'Banner dismissible',
      from: baseline.bannerDismissible ? 'yes' : 'no',
      to: form.bannerDismissible ? 'yes' : 'no',
    });
  }
  if (
    [...baseline.freeSolutionLanguages].sort().join(',') !==
    [...form.freeSolutionLanguages].sort().join(',')
  ) {
    out.push({
      key: SOLUTION_LANGUAGES_KEY,
      label: 'Free solution languages',
      from: languageList(baseline.freeSolutionLanguages),
      to: languageList(form.freeSolutionLanguages),
    });
  }
  text('brand.contactEmail', 'Support email', baseline.brandContactEmail, form.brandContactEmail);
  text('brand.authorName', 'Author name', baseline.brandAuthorName, form.brandAuthorName);
  const limitKeys = new Set([...Object.keys(baseline.limits), ...Object.keys(form.limits)]);
  for (const key of limitKeys) {
    const from = baseline.limits[key];
    const to = form.limits[key];
    if (from !== to && to !== undefined) {
      out.push({
        key: `${LIMITS_PREFIX}${key}`,
        label: key,
        from: from === undefined ? '—' : String(from),
        to: String(to),
      });
    }
  }
  return out;
}

/**
 * Only the layout/notice keys the operator moved.
 *
 * Feature flags are not in this payload and never were writable through it —
 * the server rejects `featureFlags` on this endpoint outright. They live in
 * their own module now, so this document has exactly one owner again. The
 * `jobs` block is the same: Admin → Jobs → Settings owns it, and the server
 * deep-merges the patch, so leaving it out keeps the stored block untouched.
 */
export function buildSiteConfigPatch(
  form: ConfigFormState,
  changes: ConfigChange[],
): ConsoleSiteConfig {
  const changed = new Set(changes.map((c) => c.key));
  const legalMoved = [...changed].some(isLegalKey);
  const bannerMoved = [...changed].some(isBannerKey);
  return {
    ...(changed.has(HERO_SLUG_KEY) ? { [HERO_SLUG_KEY]: form.heroSlug } : {}),
    ...(changed.has('maintenance.enabled') || changed.has('maintenance.message')
      ? {
          maintenance: { enabled: form.maintenanceEnabled, message: form.maintenanceMessage },
        }
      : {}),
    // Whole sections, exactly the keys the server validates: a cleared field
    // is sent empty so it is cleared server-side too.
    ...(legalMoved
      ? {
          legalTerms: {
            version: form.legalVersion.trim(),
            url: form.legalUrl.trim(),
            effectiveAt: localInputToRfc3339(form.legalEffectiveAt),
          },
        }
      : {}),
    ...(bannerMoved
      ? {
          announcement: {
            enabled: form.bannerEnabled,
            id: form.bannerId.trim(),
            message: form.bannerMessage.trim(),
            href: form.bannerHref.trim(),
            tone: form.bannerTone,
            dismissible: form.bannerDismissible,
          },
        }
      : {}),
    ...(changed.has(SOLUTION_LANGUAGES_KEY)
      ? { freeSolutionLanguages: [...form.freeSolutionLanguages] }
      : {}),
    ...([...changed].some(isBrandKey)
      ? {
          brand: {
            contactEmail: form.brandContactEmail.trim(),
            authorName: form.brandAuthorName.trim(),
          },
        }
      : {}),
    ...([...changed].some(isLimitKey)
      ? {
          limits: Object.fromEntries(
            [...changed]
              .filter(isLimitKey)
              .map((key) => key.slice(LIMITS_PREFIX.length))
              .map((name) => [name, form.limits[name] ?? 0]),
          ),
        }
      : {}),
  };
}

export const CHANNELS: AdminChannelDef[] = [
  { kind: 'layout', label: 'Layout', icon: LayoutIcon, accent: '#38bdf8', weight: 0.85 },
  {
    kind: 'maintenance',
    label: 'Maintenance notice',
    icon: AlertTriangleIcon,
    accent: '#fbbf24',
    weight: 1,
  },
  {
    kind: 'reports',
    label: 'Daily report',
    icon: MailIcon,
    accent: '#a78bfa',
    weight: 1.15,
    fill: true,
  },
  { kind: 'legal', label: 'Legal terms', icon: ScaleIcon, accent: '#f472b6', weight: 0.9 },
  {
    kind: 'banner',
    label: 'Announcement banner',
    icon: MegaphoneIcon,
    accent: '#fb923c',
    weight: 1,
  },
  { kind: 'brand', label: 'Brand & contact', icon: GlobeIcon, accent: '#38bdf8', weight: 0.8 },
  {
    kind: 'limits',
    label: 'Operational limits',
    icon: SlidersHorizontalIcon,
    accent: '#a3e635',
    weight: 1.05,
  },
  {
    kind: 'languages',
    label: 'Solution languages',
    icon: Code2Icon,
    accent: '#10b981',
    weight: 0.8,
  },
  { kind: 'jobs', label: 'Jobs', icon: BriefcaseIcon, accent: '#60a5fa', weight: 0.9 },
  { kind: 'flags', label: 'Flags', icon: FlagIcon, accent: '#22d3ee', weight: 0.9 },
  { kind: 'preview', label: 'Preview', icon: EyeIcon, accent: '#34d399', weight: 0.7, fill: true },
];

const SAVE_NOTE =
  'A view grant reads everything with the controls locked; saving needs Site Config manage. Saves are version-checked: if someone else saved first nothing is written, and a banner keeps your draft with Reload latest and Re-apply.';

export const PRESETS: AdminLayoutPreset[] = [
  {
    id: 'overview',
    label: 'Overview',
    info: {
      summary:
        'Every Site Config section in two columns: layout, legal terms, the Jobs settings link and the flag summary beside the daily report, maintenance notice, announcement banner, solution languages and the draft preview.',
      points: [
        'Edit any section; one Save publishes every valid pending change together.',
        'Open a pending change in Preview to read its current and draft values in full.',
        'Follow the flag summary to Feature Flags, which owns flag changes.',
      ],
      note: SAVE_NOTE,
    },
    columns: [
      { kinds: ['layout', 'brand', 'legal', 'jobs', 'flags'], weight: 0.45 },
      {
        kinds: ['reports', 'maintenance', 'banner', 'languages', 'limits', 'preview'],
        weight: 0.55,
      },
    ],
  },
  {
    id: 'ops',
    label: 'Ops',
    info: {
      summary:
        'The day-to-day controls first: the daily platform report, the maintenance notice, the announcement banner and the flag summary, with layout and legal terms beside them.',
      points: [
        'Pause, reschedule or send the daily report now (platform owner only).',
        'Switch the maintenance notice or announcement banner on with a live preview.',
      ],
      note: SAVE_NOTE,
    },
    columns: [
      { kinds: ['reports', 'maintenance', 'banner', 'limits', 'flags'], weight: 0.55 },
      { kinds: ['languages', 'brand', 'jobs', 'layout', 'legal', 'preview'], weight: 0.45 },
    ],
  },
  {
    id: 'focus',
    label: 'Focus',
    info: {
      summary:
        'One column, every section stacked full width — for long edits like the banner message or the recipient list.',
      note: SAVE_NOTE,
    },
    columns: [
      {
        kinds: [
          'reports',
          'limits',
          'brand',
          'languages',
          'layout',
          'maintenance',
          'banner',
          'legal',
          'jobs',
          'flags',
          'preview',
        ],
        weight: 1,
      },
    ],
  },
];

export const menuItemCls =
  'flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-ink2 outline-none transition hover:bg-panel2 focus-visible:bg-panel2 aria-disabled:cursor-not-allowed aria-disabled:opacity-50';
