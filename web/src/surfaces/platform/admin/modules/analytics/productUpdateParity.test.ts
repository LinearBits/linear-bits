import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { templateProblems, templateVariables } from '@linearbits/shared/templates';
import {
  fillProductUpdate,
  PRODUCT_UPDATE_VARIABLES,
  productUpdateAsks,
  productUpdateBlanks,
  productUpdateContext,
  productUpdateTemplate,
} from './productUpdateFill';
import {
  PRODUCT_UPDATE_LIBRARY,
  PRODUCT_UPDATE_STARTERS,
  resolveStarterBody,
} from './productUpdateTemplates';

const ENGAGEMENT = resolve(
  import.meta.dirname,
  '../../../../../../../backend/internal/domains/admin/engagement',
);

interface RenderFixture {
  resolve: { name: string; template: string; appUrl: string; want: string }[];
  emails: {
    name: string;
    subject: string;
    template: string;
    appUrl: string;
    values: Record<string, string>;
    wantSubject: string;
    message: string;
    sent: string;
  }[];
}

const fixture = JSON.parse(
  readFileSync(resolve(ENGAGEMENT, 'testdata/product_update_render.json'), 'utf8'),
) as RenderFixture;

/** The Go list, read from its source: every field is a plain or a raw string. */
function goLibrary() {
  const source = readFileSync(resolve(ENGAGEMENT, 'product_update_starters.go'), 'utf8');
  const start = source.indexOf('var builtInProductUpdateStarters');
  const list = source.slice(start, source.indexOf('\n}\n', start));
  const entry =
    /ID:\s+("[^\n]*"),\n\s+Label:\s+("[^\n]*"),\n\s+Badge:\s+("[^\n]*"),\n\s+Subject:\s+("[^\n]*"),\n\s+SortOrder:\s+(\d+),\n\s+BodyTemplate:\s+`([^`]*)`/g;
  const rows = [...list.matchAll(entry)].map((match) => ({
    id: JSON.parse(match[1]!) as string,
    label: JSON.parse(match[2]!) as string,
    badge: JSON.parse(match[3]!) as string,
    subject: JSON.parse(match[4]!) as string,
    sortOrder: Number(match[5]),
    bodyTemplate: match[6]!,
  }));
  expect(rows).toHaveLength(list.split('BodyTemplate:').length - 1);
  return rows;
}

/** The rows a new database starts with after baseline defaults and starter updates. */
function seededStarters() {
  const migrationsDir = resolve(ENGAGEMENT, '../../../../db/migrations/platform');
  const sql = readFileSync(resolve(migrationsDir, '002_platform_defaults.sql'), 'utf8');
  const text = "'((?:[^']|'')*)'";
  const row = new RegExp(
    `INSERT INTO platform\\.admin_product_update_starters \\([^)]*\\) VALUES \\(${[text, text, text, text, text].join(', ')}, (\\d+),`,
    'g',
  );
  const rows = [...sql.matchAll(row)].map((match) => {
    const [id, label, badge, subject, bodyTemplate] = match
      .slice(1, 6)
      .map((value) => value.replaceAll("''", "'"));
    return { id, label, badge, subject, sortOrder: Number(match[6]), bodyTemplate };
  });
  const retireSql = readFileSync(
    resolve(migrationsDir, '20261231023000_retire_code_to_pattern_starter.sql'),
    'utf8',
  );
  const update = retireSql.match(new RegExp(`SET body = ${text}\\s+WHERE id = ${text}`, 's'));
  if (update) {
    const newBody = update[1]!.replaceAll("''", "'");
    const targetId = update[2]!.replaceAll("''", "'");
    const target = rows.find((item) => item.id === targetId);
    if (target) target.bodyTemplate = newBody;
  }
  return rows;
}

const plain = ({
  id,
  label,
  badge,
  subject,
  sortOrder,
  bodyTemplate,
}: (typeof PRODUCT_UPDATE_LIBRARY)[number]) => ({
  id,
  label,
  badge,
  subject,
  sortOrder,
  bodyTemplate,
});

describe('product update starters across the browser and the server', () => {
  it('keeps the built-in library identical in both', () => {
    expect(PRODUCT_UPDATE_LIBRARY.length).toBeGreaterThanOrEqual(8);
    expect(PRODUCT_UPDATE_LIBRARY.map(plain)).toEqual(goLibrary());
  });

  it('keeps the bundled starters identical to the seeded ones', () => {
    const seeded = seededStarters();
    expect(seeded.length).toBeGreaterThan(0);
    expect(PRODUCT_UPDATE_STARTERS.map(plain)).toEqual(seeded);
  });

  it('uses each id once across both lists', () => {
    const ids = [...PRODUCT_UPDATE_STARTERS, ...PRODUCT_UPDATE_LIBRARY].map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('product update rendering', () => {
  it.each(fixture.resolve)('reads a stored starter as before: $name', (item) => {
    expect(resolveStarterBody(item.template, item.appUrl)).toBe(item.want);
    const template = { payload: { subject: 'Hello', body: item.template } };
    expect(fillProductUpdate(template, productUpdateContext(item.appUrl)).body).toBe(item.want);
  });

  it.each(fixture.emails)('previews exactly what the server sends: $name', (item) => {
    const text = fillProductUpdate(
      { payload: { subject: item.subject, body: item.template } },
      { ...productUpdateContext(item.appUrl), ...item.values },
    );
    expect(text).toEqual({ subject: item.wantSubject, body: item.message });
    expect(item.sent.startsWith(text.body)).toBe(true);
    expect(productUpdateBlanks(text)).toEqual([]);
  });

  it('fills every bundled starter just as the token replacement did', () => {
    const appUrl = 'https://academy.example.com/';
    for (const starter of PRODUCT_UPDATE_STARTERS) {
      const template = productUpdateTemplate(starter);
      expect(productUpdateAsks(template), starter.id).toBe(false);
      expect(fillProductUpdate(template, productUpdateContext(appUrl)), starter.id).toEqual({
        subject: starter.subject,
        body: starter.bodyTemplate!.replaceAll('{{APP_URL}}', 'https://academy.example.com'),
      });
    }
  });
});

describe('product update library', () => {
  it('describes every blank and has no broken tag', () => {
    const described = new Set(PRODUCT_UPDATE_VARIABLES.map((variable) => variable.key));
    expect(described.size).toBe(PRODUCT_UPDATE_VARIABLES.length);
    const used = new Set<string>();
    for (const starter of [...PRODUCT_UPDATE_STARTERS, ...PRODUCT_UPDATE_LIBRARY]) {
      const template = productUpdateTemplate(starter);
      expect(templateProblems(template.payload), starter.id).toEqual([]);
      for (const { key } of templateVariables(template)) {
        expect(described.has(key), `${starter.id}: ${key}`).toBe(true);
        used.add(key);
      }
    }
    expect([...described].filter((key) => !used.has(key))).toEqual([]);
  });

  it('leaves no blank and no stray gap once the fields are filled', () => {
    for (const starter of PRODUCT_UPDATE_LIBRARY) {
      const template = productUpdateTemplate(starter);
      const variables = templateVariables(template);
      const values = Object.fromEntries(
        variables.map((variable) => [
          variable.key,
          variable.optional ? '' : variable.type === 'date' ? '2027-01-12' : 'Sample',
        ]),
      );
      const text = fillProductUpdate(template, values);
      expect(productUpdateBlanks(text), starter.id).toEqual([]);
      expect(text.body, starter.id).not.toMatch(/\n{3,}/);
      expect(text.subject, starter.id).not.toContain('\n');
    }
  });

  it('names the blanks that are left', () => {
    expect(
      productUpdateBlanks({
        subject: 'New: {{feature}}',
        body: 'From [[Start date]], {{odd_one}}',
      }),
    ).toEqual(['Feature', 'Start date', 'Odd one']);
  });
});
