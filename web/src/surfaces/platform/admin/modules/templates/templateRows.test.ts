import { describe, expect, it } from 'vitest';
import { IN_APP_TEMPLATE_GROUPS } from './inAppTemplates';
import {
  buildTemplateRows,
  categoryLabel,
  EMPTY_TEMPLATE_FILTER,
  filterTemplateRows,
  groupTemplateRows,
  isFilterActive,
  kindGroupLabel,
  sortTemplateRows,
  templateAudiences,
  templateCategories,
  templateWarnings,
} from './templateRows';
import { PLAINTEXT_TEMPLATE_ID, type MailRegistrySnapshot } from './templatesApi';

const snapshot: MailRegistrySnapshot = {
  templates: [
    {
      id: 'password_reset',
      name: 'Password reset',
      category: 'security',
      description: 'The reset link sent when someone asks to recover their account.',
      dataType: 'mail.PasswordResetData',
      sourcePath: 'shared/mail/templates.go',
      variables: [
        { name: 'ResetURL', type: 'string', description: 'One-time reset link.', required: true },
        { name: 'UserName', type: 'string', description: 'Display name for the greeting.' },
      ],
    },
    {
      id: 'saved_search_digest',
      name: 'Saved search digest',
      category: 'jobs',
      description: 'One batched mail of new matches for a saved search.',
      dataType: 'mail.SavedSearchDigestData',
      sourcePath: 'shared/mail/templates.go',
      variables: [
        { name: 'SearchName', type: 'string', description: 'The saved search.', required: true },
      ],
    },
  ],
  messages: [
    {
      id: 'password_reset',
      name: 'Reset your password',
      category: 'security',
      templateId: 'password_reset',
      audience: 'customer',
      trigger: 'Someone asks to recover an account.',
      subject: 'Reset your password',
      sourcePath: 'internal/domains/identity/auth/password_reset.go',
      notes: 'The only mail carrying a credential-bearing link.',
    },
    {
      id: 'contact_form',
      name: 'Contact form submission',
      category: 'internal',
      templateId: PLAINTEXT_TEMPLATE_ID,
      audience: 'internal',
      trigger: 'Someone submits the public contact form.',
      subject: 'Contact form: <topic>',
      sourcePath: 'internal/domains/career/company/notify.go',
      notes: 'Goes to the operations inbox.',
    },
  ],
  delivery: {
    configured: true,
    provider: 'resend',
    from: 'hello@linearbits.com',
    contactTo: 'ops@linearbits.com',
    appBaseUrl: 'https://linearbits.com',
  },
};

describe('buildTemplateRows', () => {
  it('flattens templates, messages, and in-app groups into one keyed list', () => {
    const rows = buildTemplateRows(snapshot);
    expect(rows).toHaveLength(2 + 2 + IN_APP_TEMPLATE_GROUPS.length);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });

  it('keys the two mail kinds apart when they share an id', () => {
    const rows = buildTemplateRows(snapshot);
    const shared = rows.filter((row) => row.id === 'password_reset');
    expect(shared.map((row) => row.key).sort()).toEqual([
      'message:password_reset',
      'template:password_reset',
    ]);
  });

  it('links a template to the messages that render through it', () => {
    const rows = buildTemplateRows(snapshot);
    const template = rows.find((row) => row.key === 'template:password_reset');
    expect(template?.usedBy).toEqual(['password_reset']);
    const unused = rows.find((row) => row.key === 'template:saved_search_digest');
    expect(unused?.usedBy).toEqual([]);
    expect(unused?.trigger).toContain('No message');
  });

  it('marks a plain-text message as carrying no parent template', () => {
    const rows = buildTemplateRows(snapshot);
    const plain = rows.find((row) => row.key === 'message:contact_form');
    expect(plain?.templateId).toBe('');
    expect(plain?.engine).toContain('Plain text');
    expect(plain?.variables).toEqual([]);
  });

  it('inherits the parent template variables on a templated message', () => {
    const rows = buildTemplateRows(snapshot);
    const message = rows.find((row) => row.key === 'message:password_reset');
    expect(message?.variables.map((v) => v.name)).toEqual(['ResetURL', 'UserName']);
    expect(message?.templateId).toBe('password_reset');
  });

  // The mail half comes from the API and the in-app half is compiled in, so a
  // failed fetch has to degrade to the in-app groups rather than to nothing.
  it('still lists the in-app groups when the registry failed to load', () => {
    const rows = buildTemplateRows(null);
    expect(rows).toHaveLength(IN_APP_TEMPLATE_GROUPS.length);
    expect(rows.every((row) => row.kind === 'in-app')).toBe(true);
  });

  it('never marks an in-app row previewable', () => {
    const rows = buildTemplateRows(snapshot).filter((row) => row.kind === 'in-app');
    expect(rows.every((row) => !row.previewable)).toBe(true);
    expect(
      buildTemplateRows(snapshot)
        .filter((row) => row.kind !== 'in-app')
        .every((row) => row.previewable),
    ).toBe(true);
  });
});

// The console ships separately from the API, so an older build can answer with
// keys missing or holding something that is not a list. Reading those unguarded
// took the whole module down with a TypeError rather than degrading.
describe('buildTemplateRows under API version skew', () => {
  const degraded = [
    ['no messages key', { templates: snapshot.templates, delivery: snapshot.delivery }],
    ['no templates key', { messages: snapshot.messages, delivery: snapshot.delivery }],
    ['null lists', { templates: null, messages: null, delivery: snapshot.delivery }],
    ['lists that are not arrays', { templates: {}, messages: 'nope', delivery: snapshot.delivery }],
  ] as const;

  it.each(degraded)('survives a payload with %s', (_label, payload) => {
    const rows = buildTemplateRows(payload as unknown as MailRegistrySnapshot);
    // Whatever the API withheld, the compiled-in half is always listed.
    expect(rows.filter((row) => row.kind === 'in-app')).toHaveLength(IN_APP_TEMPLATE_GROUPS.length);
  });

  it('lists a template whose variables the API omitted, without them', () => {
    const rows = buildTemplateRows({
      ...snapshot,
      templates: [{ ...snapshot.templates[0]!, variables: undefined as never }],
      messages: [],
    });
    const row = rows.find((r) => r.key === 'template:password_reset');
    expect(row?.variables).toEqual([]);
    expect(row?.name).toBe('Password reset');
  });

  it('carries no variables onto a message whose template the API omitted', () => {
    const rows = buildTemplateRows({ ...snapshot, templates: [] });
    const row = rows.find((r) => r.key === 'message:password_reset');
    expect(row?.variables).toEqual([]);
    // The message is still listed with everything the API did send.
    expect(row?.subject).toBe('Reset your password');
  });
});

describe('filterTemplateRows', () => {
  const rows = buildTemplateRows(snapshot);

  it('returns everything under the empty filter', () => {
    expect(filterTemplateRows(rows, EMPTY_TEMPLATE_FILTER)).toHaveLength(rows.length);
    expect(isFilterActive(EMPTY_TEMPLATE_FILTER)).toBe(false);
  });

  // "reset password" and "password reset" are the same question; an operator
  // typing the phrasing the product does not use must still find the mail.
  it('matches every term regardless of order', () => {
    const forward = filterTemplateRows(rows, { ...EMPTY_TEMPLATE_FILTER, query: 'password reset' });
    const reversed = filterTemplateRows(rows, {
      ...EMPTY_TEMPLATE_FILTER,
      query: 'reset password',
    });
    expect(forward.map((row) => row.key).sort()).toEqual(reversed.map((row) => row.key).sort());
    expect(forward.length).toBeGreaterThan(0);
  });

  it('searches variables and subjects, not just names', () => {
    expect(
      filterTemplateRows(rows, { ...EMPTY_TEMPLATE_FILTER, query: 'reseturl' }).map((r) => r.key),
    ).toContain('template:password_reset');
    expect(
      filterTemplateRows(rows, { ...EMPTY_TEMPLATE_FILTER, query: 'contact form' }).map(
        (r) => r.key,
      ),
    ).toContain('message:contact_form');
  });

  it('narrows by kind, category, and audience', () => {
    expect(
      filterTemplateRows(rows, { ...EMPTY_TEMPLATE_FILTER, kind: 'in-app' }).every(
        (row) => row.kind === 'in-app',
      ),
    ).toBe(true);
    expect(
      filterTemplateRows(rows, { ...EMPTY_TEMPLATE_FILTER, category: 'security' }).every(
        (row) => row.category === 'security',
      ),
    ).toBe(true);
    expect(
      filterTemplateRows(rows, { ...EMPTY_TEMPLATE_FILTER, audience: 'internal' }).map(
        (row) => row.key,
      ),
    ).toEqual(['message:contact_form']);
  });

  it('reports an active filter for each dimension', () => {
    expect(isFilterActive({ ...EMPTY_TEMPLATE_FILTER, query: ' ' })).toBe(false);
    expect(isFilterActive({ ...EMPTY_TEMPLATE_FILTER, query: 'x' })).toBe(true);
    expect(isFilterActive({ ...EMPTY_TEMPLATE_FILTER, kind: 'message' })).toBe(true);
    expect(isFilterActive({ ...EMPTY_TEMPLATE_FILTER, category: 'jobs' })).toBe(true);
    expect(isFilterActive({ ...EMPTY_TEMPLATE_FILTER, audience: 'customer' })).toBe(true);
  });
});

describe('sortTemplateRows and groupTemplateRows', () => {
  const rows = buildTemplateRows(snapshot);

  it('puts messages before templates before in-app rows when grouping by kind', () => {
    const sorted = sortTemplateRows(rows, 'kind');
    const order = sorted.map((row) => row.kind);
    expect(order.indexOf('template')).toBeGreaterThan(order.lastIndexOf('message'));
    expect(order.indexOf('in-app')).toBeGreaterThan(order.lastIndexOf('template'));
  });

  it('sorts by name within a group', () => {
    const messages = sortTemplateRows(rows, 'kind').filter((row) => row.kind === 'message');
    expect(messages.map((row) => row.name)).toEqual(
      [...messages.map((row) => row.name)].sort((a, b) => a.localeCompare(b)),
    );
  });

  it('collapses to a single heading when sorting by name', () => {
    const groups = groupTemplateRows(sortTemplateRows(rows, 'name'), 'name');
    expect(groups).toHaveLength(1);
    expect(groups[0]?.rows).toHaveLength(rows.length);
  });

  it('labels groups with human names', () => {
    const groups = groupTemplateRows(sortTemplateRows(rows, 'kind'), 'kind');
    expect(groups.map((group) => group.label)).toEqual([
      kindGroupLabel('message'),
      kindGroupLabel('template'),
      kindGroupLabel('in-app'),
    ]);
  });

  it('preserves every row through grouping', () => {
    const groups = groupTemplateRows(sortTemplateRows(rows, 'category'), 'category');
    expect(groups.flatMap((group) => group.rows)).toHaveLength(rows.length);
  });
});

describe('filter option lists', () => {
  const rows = buildTemplateRows(snapshot);

  it('lists each category once, ordered by its label', () => {
    const categories = templateCategories(rows);
    expect(new Set(categories).size).toBe(categories.length);
    expect(categories.map(categoryLabel)).toEqual(
      [...categories.map(categoryLabel)].sort((a, b) => a.localeCompare(b)),
    );
  });

  it('lists each audience once', () => {
    const audiences = templateAudiences(rows);
    expect(new Set(audiences).size).toBe(audiences.length);
    expect(audiences).toContain('customer');
    expect(audiences).toContain('internal');
  });

  it('falls back to the raw key for a category it has no label for', () => {
    expect(categoryLabel('growth')).toBe('Growth & Engagement');
    expect(categoryLabel('brand-new')).toBe('brand-new');
  });
});

describe('templateWarnings', () => {
  const rows = buildTemplateRows(snapshot);

  it('leads with unconfigured delivery, because nothing else matters then', () => {
    const warnings = templateWarnings(rows, {
      ...snapshot.delivery,
      configured: false,
      provider: 'none',
    });
    expect(warnings[0]?.id).toBe('delivery-unconfigured');
    expect(warnings[0]?.severity).toBe('warn');
    // The count has to be the mail rows only — the in-app groups are unaffected.
    expect(warnings[0]?.detail).toContain('4 email entries');
  });

  it('warns about a missing app URL and ops inbox only when delivery is live', () => {
    const live = templateWarnings(rows, { ...snapshot.delivery, appBaseUrl: '', contactTo: '' });
    expect(live.map((w) => w.id)).toEqual(
      expect.arrayContaining(['no-app-base-url', 'no-contact-inbox']),
    );
    const down = templateWarnings(rows, {
      ...snapshot.delivery,
      configured: false,
      appBaseUrl: '',
      contactTo: '',
    });
    expect(down.map((w) => w.id)).not.toContain('no-app-base-url');
    expect(down.map((w) => w.id)).not.toContain('no-contact-inbox');
  });

  // An unused template is a fact, not a defect — without Jobs embedded, nothing
  // registers a message for the saved-search digest.
  it('reports an unused template as info, not a warning', () => {
    const warnings = templateWarnings(rows, snapshot.delivery);
    const unused = warnings.find((w) => w.id === 'unused-saved_search_digest');
    expect(unused?.severity).toBe('info');
    expect(warnings.find((w) => w.id === 'unused-password_reset')).toBeUndefined();
  });

  it('says nothing when everything is configured and used', () => {
    const healthy: MailRegistrySnapshot = {
      ...snapshot,
      templates: snapshot.templates.filter((t) => t.id === 'password_reset'),
    };
    expect(templateWarnings(buildTemplateRows(healthy), healthy.delivery)).toEqual([]);
  });

  it('stays quiet about delivery it has no snapshot for', () => {
    expect(templateWarnings(buildTemplateRows(null), null)).toEqual([]);
  });
});
