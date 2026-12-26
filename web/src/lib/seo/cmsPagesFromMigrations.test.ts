import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { replayCmsPages, type MigrationFile } from './cmsPagesFromMigrations';

const MIGRATIONS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../backend/db/migrations',
);

const MODULE_ORDER = [
  'base',
  'identity',
  'platform',
  'erp',
  'billing',
  'learn',
  'jobs',
  'collab',
  'video',
];

function repoMigrations(): MigrationFile[] {
  const out: MigrationFile[] = [];
  for (const mod of MODULE_ORDER) {
    const modDir = join(MIGRATIONS_DIR, mod);
    for (const name of readdirSync(modDir)) {
      if (/^\d+_.+\.sql$/.test(name)) {
        out.push({ name: `${mod}/${name}`, sql: readFileSync(join(modDir, name), 'utf8') });
      }
    }
  }
  return out;
}

const SEED = `insert into platform.pages (slug, title, summary, published, content) values
('terms', 'Terms', 'Old terms', true, jsonb_build_object('version', 1, 'root', jsonb_build_array(
  jsonb_build_object('id', 'terms-intro', 'pluginId', 'text', 'data', jsonb_build_object('body', E'Old body'))))),
('privacy', 'Privacy', 'Old privacy', true, jsonb_build_object('version', 1, 'root', jsonb_build_array(
  jsonb_build_object('id', 'privacy-intro', 'pluginId', 'text', 'data', jsonb_build_object('body', E'Old privacy body')))))
on conflict (slug) do nothing;`;

function body(pages: ReturnType<typeof replayCmsPages>, slug: string): unknown {
  return pages.get(slug)?.root[0]?.data.body;
}

describe('replayCmsPages', () => {
  it('replays the repository migrations to the latest write of every policy page', () => {
    const pages = replayCmsPages(repoMigrations());
    for (const slug of ['terms', 'privacy', 'refunds', 'cookies', 'subprocessors', 'help']) {
      expect(pages.get(slug)?.source, slug).toBe('platform/002_platform_defaults.sql');
      expect(pages.get(slug)?.root.length, slug).toBeGreaterThan(3);
    }
  });

  it('answers the Help free/pro questions with the open problem library policy', () => {
    const help = replayCmsPages(repoMigrations()).get('help')!;
    const free = String(help.root.find((block) => block.id === 'help-free')?.data.body);
    const pro = String(help.root.find((block) => block.id === 'help-pro')?.data.body);
    expect(free).toMatch(
      /^What is free\?\n\nSign in free to open every problem across Easy, Medium, and Hard/,
    );
    expect(free).toContain(
      'Medium and Hard problems show a read-only preview of the problem statement until you sign in free',
    );
    expect(free).toContain('saved in this browser');
    expect(free).toContain('keeps your bookmarks, tags');
    expect(pro).toMatch(
      /^What does Pro add\?\n\nPro saves your progress, notes, drafts, plans, and review history/,
    );
    for (const body of [free, pro]) {
      expect(body.replace('24-problem Free Practice Plan', '')).not.toMatch(
        /20 core|full problem library|Java solutions|\d/,
      );
    }
  });

  it('applies a later per-block Help edit on top of the baseline seed', () => {
    const migrations = repoMigrations();
    const edit: MigrationFile = {
      name: 'platform/20270101000000_edit_help_free.sql',
      sql: `update platform.pages as page
set content = jsonb_set(page.content, '{root}', (
  select jsonb_agg(case when entry.node->>'id' = 'help-free'
    then jsonb_set(entry.node, '{data,body}', to_jsonb(E'Edited free answer'::text))
    else entry.node end order by entry.ordinality)
  from jsonb_array_elements(page.content->'root') with ordinality as entry(node, ordinality)))
where page.slug = 'help';`,
    };
    const help = replayCmsPages([...migrations, edit]).get('help')!;
    expect(help.source).toBe('platform/20270101000000_edit_help_free.sql');
    expect(help.root.find((block) => block.id === 'help-free')?.data.body).toBe(
      'Edited free answer',
    );
    // Every other Help block is the baseline's.
    expect(help.root.find((block) => block.id === 'help-contact')?.data.body).toMatch(
      /^Who do I write to\?/,
    );
  });

  it('lets a later do-update row replace a seed and a do-nothing row leave it', () => {
    const pages = replayCmsPages([
      { name: '001_seed.sql', sql: SEED },
      {
        name: '002_again.sql',
        sql: SEED.replace(/Old body/, 'Ignored body'),
      },
      {
        name: '003_rewrite.sql',
        sql: `insert into platform.pages (slug, title, summary, published, content) values
('terms', 'Terms', 'New terms', true, jsonb_build_object('version', 1, 'root', jsonb_build_array(
  jsonb_build_object('id', 'terms-intro', 'pluginId', 'text', 'data', jsonb_build_object('body', E'New body')))))
on conflict (slug) do update set summary = excluded.summary, content = excluded.content;`,
      },
    ]);
    expect(body(pages, 'terms')).toBe('New body');
    expect(pages.get('terms')?.source).toBe('003_rewrite.sql');
    expect(body(pages, 'privacy')).toBe('Old privacy body');
  });

  it('names the migration when a page write uses SQL it cannot replay', () => {
    expect(() =>
      replayCmsPages([
        { name: '001_seed.sql', sql: SEED },
        {
          name: '002_regexp.sql',
          sql: `update platform.pages set summary = regexp_replace(summary, 'Old', 'New') where slug = 'terms';`,
        },
      ]),
    ).toThrow(/002_regexp\.sql: cannot replay a platform\.pages write/);
  });

  it('refuses a multi-row VALUES CTE instead of replaying only its first row', () => {
    expect(() =>
      replayCmsPages([
        { name: '001_seed.sql', sql: SEED },
        {
          name: '002_bulk.sql',
          sql: `with replacement(slug, summary) as (values ('terms', 'T2'), ('privacy', 'P2'))
update platform.pages as page set summary = replacement.summary
from replacement where page.slug = replacement.slug;`,
        },
      ]),
    ).toThrow(/002_bulk\.sql: cannot replay a platform\.pages write/);
  });

  it('refuses an UPDATE … FROM a table that is not one of its CTEs', () => {
    expect(() =>
      replayCmsPages([
        { name: '001_seed.sql', sql: SEED },
        {
          name: '002_join.sql',
          sql: `update platform.pages set published = false from retired where slug = 'terms';`,
        },
      ]),
    ).toThrow(/002_join\.sql: cannot replay a platform\.pages write/);
  });

  it('refuses a page write hidden in a dollar-quoted block', () => {
    expect(() =>
      replayCmsPages([
        { name: '001_seed.sql', sql: SEED },
        {
          name: '002_do.sql',
          sql: `do $$
begin
  update platform.pages set summary = 'Changed' where slug = 'terms';
end
$$;`,
        },
      ]),
    ).toThrow(/002_do\.sql: cannot replay a platform\.pages write/);
  });
});
