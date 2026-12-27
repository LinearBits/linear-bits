import type { SavedTemplate } from '@linearbits/shared/templates';
import { readTemplateParts } from './readTemplateParts';
import type { TemplateApp, TemplateInput } from './templateLibrary';

const FORMAT = 'linearbits-templates';
const MAX_FILE_BYTES = 2_000_000;
export const TEMPLATE_FILE_LIMIT = 300;
const SURFACE = /^[A-Za-z0-9._:-]{1,100}$/;
const APPS: Readonly<Record<TemplateApp, string>> = {
  learn: 'Learn',
  jobs: 'Jobs',
  erp: 'ERP',
  admin: 'Admin',
};

export const templateAppLabel = (app: TemplateApp): string => APPS[app];

/** What a surface is called for a person: `entity:SalesOrder` is "Sales order". */
export function templateSurfaceLabel(surface: string): string {
  const words = surface
    .replace(/^entity:/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_.:]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export interface PlacedTemplate {
  readonly app: TemplateApp;
  readonly template: SavedTemplate;
}

/** A file another person, or another account of yours, can add. */
export function templateFile(items: readonly PlacedTemplate[], at = new Date()): string {
  return JSON.stringify(
    {
      format: FORMAT,
      version: 1,
      exportedAt: at.toISOString(),
      templates: items.map(({ app, template }) => {
        const { surface, title, description, category, tags, when, payload, variables } = template;
        return { app, surface, title, description, category, tags, when, payload, variables };
      }),
    },
    null,
    2,
  );
}

export interface FiledTemplate {
  readonly app: TemplateApp;
  readonly surface: string;
  readonly input: TemplateInput;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown, limit: number) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : undefined;

export interface TemplateFileContents {
  readonly templates: readonly FiledTemplate[];
  /** Entries that are not a template this app knows. */
  readonly unreadable: number;
  /** Entries past the most one file can add. */
  readonly over: number;
}

/** Throws an `Error` with words for the person when the file is not one of ours. */
export async function readTemplateFile(file: Blob): Promise<TemplateFileContents> {
  if (file.size > MAX_FILE_BYTES) throw new Error('This file is too large to be templates.');
  return readTemplateText(await file.text());
}

function readTemplateText(source: string): TemplateFileContents {
  let file: unknown;
  try {
    file = JSON.parse(source);
  } catch {
    file = null;
  }
  if (!isRecord(file) || file['format'] !== FORMAT || !Array.isArray(file['templates'])) {
    throw new Error('This is not a template file. Choose one you downloaded from this page.');
  }
  if (file['version'] !== 1) {
    throw new Error('This file is from a newer version. Reload the page and try again.');
  }
  const found: FiledTemplate[] = [];
  const entries = file['templates'].slice(0, TEMPLATE_FILE_LIMIT);
  for (const item of entries) {
    const parts = isRecord(item) ? readTemplateParts(item) : null;
    if (!isRecord(item) || !parts) continue;
    const app = item['app'];
    const surface = item['surface'];
    const title = text(item['title'], 120);
    if (typeof app !== 'string' || !Object.hasOwn(APPS, app)) continue;
    if (typeof surface !== 'string' || !SURFACE.test(surface) || !title) continue;
    found.push({
      app: app as TemplateApp,
      surface,
      input: {
        ...parts,
        title,
        description: text(parts.description, 400),
        category: text(parts.category, 60),
        when: text(parts.when, 200),
        tags: parts.tags?.flatMap((tag) => text(tag, 40) ?? []),
      },
    });
  }
  if (found.length === 0) throw new Error('This file has no templates to add.');
  return {
    templates: found,
    unreadable: entries.length - found.length,
    over: file['templates'].length - entries.length,
  };
}
