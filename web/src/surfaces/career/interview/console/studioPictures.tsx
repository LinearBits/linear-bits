/**
 * Pictures for the studio's dropdowns: role illustrations, company logos,
 * question-category art and duration clocks. Each list is the option set an
 * ImageSelect / ImageCombobox renders; the art is drawn in `currentColor` on a
 * tinted tile, so one glyph works in every theme.
 */
import type { ReactNode } from 'react';
import { companyLogoUrl } from '@/components/shared/CompanyAvatar';
import { INTERVIEW_COMPANIES } from '@/content/interviewCompanies';
import type { QuestionCategory } from '@/platform/api/interviewApi';
import type { ImageSelectOption } from './ImageSelect';
import { PREP_DURATION_META } from './panels/prep/prepDurationIcons';
import './image-select.css';

function Art({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

const soft = { fill: 'currentColor', fillOpacity: 0.18 } as const;

const ROLE_ART = {
  software: (
    <Art>
      <rect x="3" y="4.5" width="18" height="13" rx="2" {...soft} />
      <path d="M9 9.5 6.5 12 9 14.5M15 9.5l2.5 2.5-2.5 2.5M12.8 8.8l-1.6 6.4" />
      <path d="M8 20.5h8" />
    </Art>
  ),
  frontend: (
    <Art>
      <rect x="3" y="4" width="18" height="16" rx="2" {...soft} />
      <path d="M3 8h18" />
      <circle cx="5.6" cy="6" r=".5" fill="currentColor" />
      <circle cx="7.4" cy="6" r=".5" fill="currentColor" />
      <rect x="6" y="11" width="5" height="6" rx="1" />
      <path d="M13.5 11.5h4.5M13.5 14h4.5M13.5 16.5h3" />
    </Art>
  ),
  backend: (
    <Art>
      <rect x="4" y="3.5" width="16" height="5.5" rx="1.5" {...soft} />
      <rect x="4" y="9.25" width="16" height="5.5" rx="1.5" {...soft} />
      <rect x="4" y="15" width="16" height="5.5" rx="1.5" {...soft} />
      <path d="M7.5 6.25h.01M7.5 12h.01M7.5 17.75h.01M11 6.25h5.5M11 12h5.5M11 17.75h5.5" />
    </Art>
  ),
  fullstack: (
    <Art>
      <path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z" {...soft} />
      <path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5" />
    </Art>
  ),
  mobile: (
    <Art>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" {...soft} />
      <path d="M10.5 5h3M11 18.5h2" />
      <rect x="9.25" y="8" width="5.5" height="6.5" rx="1" />
    </Art>
  ),
  data: (
    <Art>
      <ellipse cx="12" cy="5.5" rx="7" ry="2.5" {...soft} />
      <path d="M5 5.5v13c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-13" />
      <path d="M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" />
    </Art>
  ),
  ml: (
    <Art>
      <circle cx="5" cy="7" r="2" {...soft} />
      <circle cx="5" cy="17" r="2" {...soft} />
      <circle cx="12" cy="12" r="2.5" {...soft} />
      <circle cx="19" cy="6" r="2" {...soft} />
      <circle cx="19" cy="18" r="2" {...soft} />
      <path d="m6.8 7.9 3.1 2.6M6.8 16.1l3.1-2.6M14.3 10.8l3-3.4M14.3 13.2l3 3.4" />
    </Art>
  ),
  sre: (
    <Art>
      <path
        d="M7 18.5a4.5 4.5 0 0 1-.6-8.96 6 6 0 0 1 11.5 1.46A3.75 3.75 0 0 1 17.25 18.5H7Z"
        {...soft}
      />
      <path d="m9.5 13.5 2 2 3.5-4" />
    </Art>
  ),
  security: (
    <Art>
      <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6L12 3Z" {...soft} />
      <rect x="9" y="11" width="6" height="4.5" rx="1" />
      <path d="M10.25 11V9.6a1.75 1.75 0 0 1 3.5 0V11" />
    </Art>
  ),
  manager: (
    <Art>
      <circle cx="12" cy="7" r="3" {...soft} />
      <path d="M6.5 20a5.5 5.5 0 0 1 11 0" />
      <circle cx="4.5" cy="10.5" r="1.8" />
      <circle cx="19.5" cy="10.5" r="1.8" />
      <path d="M2 18a3 3 0 0 1 4.2-2.75M22 18a3 3 0 0 0-4.2-2.75" />
    </Art>
  ),
  product: (
    <Art>
      <path d="M4 20V4" />
      <path d="M4 5h11l-2 3.5L15 12H4" {...soft} />
      <path d="M8 16.5h12M14 20h6" />
    </Art>
  ),
  design: (
    <Art>
      <path d="m14.5 4.5 5 5L9 20H4v-5L14.5 4.5Z" {...soft} />
      <path d="m12.5 6.5 5 5M4 20l4-4" />
    </Art>
  ),
} as const;

export const ROLE_OPTIONS: ImageSelectOption[] = [
  {
    value: 'swe',
    label: 'Software Engineer',
    hint: 'General engineering loop',
    art: ROLE_ART.software,
    tint: 'oklch(0.7 0.13 255)',
  },
  {
    value: 'frontend',
    label: 'Frontend Engineer',
    hint: 'UI, state, accessibility',
    art: ROLE_ART.frontend,
    tint: 'oklch(0.72 0.14 200)',
  },
  {
    value: 'backend',
    label: 'Backend Engineer',
    hint: 'APIs, storage, services',
    art: ROLE_ART.backend,
    tint: 'oklch(0.66 0.13 280)',
  },
  {
    value: 'fullstack',
    label: 'Full-stack Engineer',
    hint: 'End-to-end features',
    art: ROLE_ART.fullstack,
    tint: 'oklch(0.7 0.14 160)',
  },
  {
    value: 'mobile',
    label: 'Mobile Engineer',
    hint: 'iOS, Android, cross-platform',
    art: ROLE_ART.mobile,
    tint: 'oklch(0.72 0.15 135)',
  },
  {
    value: 'data',
    label: 'Data Engineer',
    hint: 'Pipelines and warehouses',
    art: ROLE_ART.data,
    tint: 'oklch(0.74 0.13 75)',
  },
  {
    value: 'ml',
    label: 'Machine Learning Engineer',
    hint: 'Models in production',
    art: ROLE_ART.ml,
    tint: 'oklch(0.68 0.16 320)',
  },
  {
    value: 'sre',
    label: 'Site Reliability Engineer',
    hint: 'Uptime, on-call, infra',
    art: ROLE_ART.sre,
    tint: 'oklch(0.7 0.12 230)',
  },
  {
    value: 'security',
    label: 'Security Engineer',
    hint: 'Threats and hardening',
    art: ROLE_ART.security,
    tint: 'oklch(0.66 0.17 25)',
  },
  {
    value: 'em',
    label: 'Engineering Manager',
    hint: 'People and delivery',
    art: ROLE_ART.manager,
    tint: 'oklch(0.7 0.13 50)',
  },
  {
    value: 'pm',
    label: 'Product Manager',
    hint: 'Strategy and trade-offs',
    art: ROLE_ART.product,
    tint: 'oklch(0.7 0.15 350)',
  },
  {
    value: 'design',
    label: 'Product Designer',
    hint: 'Craft and critique',
    art: ROLE_ART.design,
    tint: 'oklch(0.72 0.14 300)',
  },
];

export const COMPANY_OPTIONS: ImageSelectOption[] = INTERVIEW_COMPANIES.flatMap((company) => {
  const image = companyLogoUrl(company.id);
  return image ? [{ value: company.id, label: company.name, image, tint: company.color }] : [];
});

export const ROLE_FALLBACK_ART = ROLE_ART.software;

export const COMPANY_FALLBACK_ART = (
  <Art>
    <path d="M4 20.5V6l7-3v17.5M11 8.5l9 3v9" {...soft} />
    <path d="M7 8.5h1M7 12h1M7 15.5h1M14 14h2.5M14 17h2.5M2.5 20.5h19" />
  </Art>
);

const CATEGORY_ART: Record<QuestionCategory, { art: ReactNode; tint: string; hint: string }> = {
  general: {
    hint: 'Warm-up and context',
    tint: 'oklch(0.72 0.1 240)',
    art: (
      <Art>
        <path d="M5 17.5 3.5 21l4.25-1.6A8.5 8.5 0 1 0 5 17.5Z" {...soft} />
        <path d="M9 11h.01M12 11h.01M15 11h.01" />
      </Art>
    ),
  },
  technical: {
    hint: 'Depth and trade-offs',
    tint: 'oklch(0.7 0.13 200)',
    art: (
      <Art>
        <circle cx="12" cy="12" r="3" {...soft} />
        <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
      </Art>
    ),
  },
  behavioral: {
    hint: 'Ownership and impact',
    tint: 'oklch(0.72 0.14 50)',
    art: (
      <Art>
        <circle cx="9" cy="8" r="3" {...soft} />
        <path d="M3.5 19.5a5.5 5.5 0 0 1 11 0" />
        <path d="M15.5 4.5h5v4h-2l-1.5 1.5V8.5h-1.5z" />
      </Art>
    ),
  },
  'system-design': {
    hint: 'Architecture and scale',
    tint: 'oklch(0.68 0.14 290)',
    art: (
      <Art>
        <rect x="9" y="3" width="6" height="4.5" rx="1" {...soft} />
        <rect x="3" y="16.5" width="6" height="4.5" rx="1" {...soft} />
        <rect x="15" y="16.5" width="6" height="4.5" rx="1" {...soft} />
        <path d="M12 7.5v4.5M6 16.5V12h12v4.5" />
      </Art>
    ),
  },
  coding: {
    hint: 'Implementation',
    tint: 'oklch(0.7 0.14 150)',
    art: (
      <Art>
        <rect x="3" y="4.5" width="18" height="15" rx="2" {...soft} />
        <path d="m8 10-2.5 2L8 14M16 10l2.5 2-2.5 2M13 9l-2 6" />
      </Art>
    ),
  },
};

const CATEGORY_LABEL: Record<QuestionCategory, string> = {
  general: 'General',
  technical: 'Technical',
  behavioral: 'Behavioral',
  'system-design': 'System design',
  coding: 'Coding',
};

export function categoryOptions(
  categories: readonly QuestionCategory[],
): ImageSelectOption<QuestionCategory>[] {
  return categories.map((category) => ({
    value: category,
    label: CATEGORY_LABEL[category],
    hint: CATEGORY_ART[category].hint,
    art: CATEGORY_ART[category].art,
    tint: CATEGORY_ART[category].tint,
  }));
}

export const ALL_CATEGORIES_OPTION: ImageSelectOption<'all'> = {
  value: 'all',
  label: 'All categories',
  hint: 'Every curated question',
  tint: 'oklch(0.7 0.02 260)',
  art: (
    <Art>
      <rect x="4" y="4" width="7" height="7" rx="1.5" {...soft} />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" {...soft} />
    </Art>
  ),
};

const DURATION_HINT: Record<30 | 45 | 60 | 90, string> = {
  30: 'Screen · one focus area',
  45: 'Standard loop round',
  60: 'Deep dive · two areas',
  90: 'Onsite block · full loop',
};

export function durationOptions(durations: readonly number[]): ImageSelectOption<string>[] {
  return durations.flatMap((minutes) => {
    const meta = PREP_DURATION_META[minutes as 30 | 45 | 60 | 90];
    if (!meta) return [];
    const { Icon } = meta;
    return [
      {
        value: String(minutes),
        label: `${minutes} minutes`,
        hint: DURATION_HINT[minutes as 30 | 45 | 60 | 90],
        art: <Icon className="h-full w-full" />,
        tint: 'var(--accent)',
      },
    ];
  });
}

const TEMPLATE_ART: Record<string, { art: ReactNode; tint: string }> = {
  balanced: {
    tint: 'oklch(0.7 0.12 250)',
    art: (
      <Art>
        <path d="M12 4v16M7 20h10M5 7h14" />
        <path d="m5 7-2.5 6a2.5 2.5 0 0 0 5 0L5 7ZM19 7l-2.5 6a2.5 2.5 0 0 0 5 0L19 7Z" {...soft} />
      </Art>
    ),
  },
  coding: CATEGORY_ART.coding,
  'system-design': CATEGORY_ART['system-design'],
  behavioral: CATEGORY_ART.behavioral,
  'full-loop': {
    tint: 'oklch(0.7 0.14 160)',
    art: (
      <Art>
        <path d="M20 12a8 8 0 1 1-2.35-5.65" />
        <path d="M20 4.5V9h-4.5" />
        <circle cx="12" cy="12" r="3" {...soft} />
      </Art>
    ),
  },
};

export function templateOptions(
  templates: readonly { id: string; label: string; criteria: readonly unknown[] }[],
): ImageSelectOption[] {
  return templates.map((template) => ({
    value: template.id,
    label: template.label,
    hint: `${template.criteria.length} criteria`,
    art: TEMPLATE_ART[template.id]?.art ?? CATEGORY_ART.general.art,
    tint: TEMPLATE_ART[template.id]?.tint ?? CATEGORY_ART.general.tint,
  }));
}

const VERDICT_ART = {
  strong_hire: {
    tint: 'var(--good)',
    hint: 'Raise the bar',
    art: (
      <Art>
        <path d="m6 13 6-6 6 6M6 19l6-6 6 6" />
      </Art>
    ),
  },
  hire: {
    tint: 'oklch(0.72 0.14 150)',
    hint: 'Clear yes',
    art: (
      <Art>
        <path d="m6 15 6-6 6 6" />
      </Art>
    ),
  },
  lean_hire: {
    tint: 'var(--warn)',
    hint: 'Yes, with gaps',
    art: (
      <Art>
        <path d="M5 12h14M15 8l4 4-4 4" />
      </Art>
    ),
  },
  no_hire: {
    tint: 'var(--bad)',
    hint: 'Not this time',
    art: (
      <Art>
        <path d="m6 9 6 6 6-6" />
      </Art>
    ),
  },
} as const;

export function verdictOptions(
  verdicts: readonly { value: string; label: string }[],
): ImageSelectOption[] {
  return [
    {
      value: '',
      label: 'Select…',
      hint: 'No recommendation yet',
      tint: 'var(--text-3)',
      art: (
        <Art>
          <circle cx="12" cy="12" r="7.5" strokeDasharray="3 3" />
        </Art>
      ),
    },
    ...verdicts.flatMap((verdict) => {
      const meta = VERDICT_ART[verdict.value as keyof typeof VERDICT_ART];
      return meta
        ? [
            {
              value: verdict.value,
              label: verdict.label,
              hint: meta.hint,
              art: meta.art,
              tint: meta.tint,
            },
          ]
        : [];
    }),
  ];
}
