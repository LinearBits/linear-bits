import { describe, expect, it } from 'vitest';
import {
  APPS,
  COMPANY,
  FAQ,
  LAYERS,
  SERVICES,
  STEPS,
  layerStacks,
  type ServiceSurface,
} from './company';
import { APP_GLYPHS } from '@/lib/products/AppGlyph';
import {
  resolveSurfaceHref,
  type ServiceHrefResolvers,
} from '@/surfaces/marketing/company-site/lib/serviceHref';

const KNOWN_STATUSES = new Set(['live', 'free', 'soon']);
const KNOWN_SURFACES = new Set<ServiceSurface>(['app', 'job', 'erp']);

const PUBLIC_URLS: ServiceHrefResolvers = {
  appUrl: (path = '') => `https://linearbits.com${path}`,
  jobUrl: (path = '') => `https://linearbits.com/jobs${path}`,
  erpUrl: (path = '') => `https://linearbits.com/erp${path}`,
};

describe('layers', () => {
  it('stacks Learn, Jobs, and ERP in that order', () => {
    expect(LAYERS.map((l) => l.id)).toEqual(['learn', 'jobs', 'erp']);
  });

  it('gives every layer exactly one product and five apps', () => {
    const stacks = layerStacks(SERVICES);
    expect(stacks.map((s) => s.product.id)).toEqual(['learn', 'job', 'erp']);
    for (const { layer, apps } of stacks) expect(apps, layer.id).toHaveLength(5);
  });

  it('drops a layer whose product is missing', () => {
    const stacks = layerStacks(SERVICES.filter((s) => s.id !== 'erp'));
    expect(stacks.map((s) => s.layer.id)).toEqual(['learn', 'jobs']);
  });
});

describe('catalog integrity', () => {
  it('has globally unique product and app ids', () => {
    const ids = [...SERVICES.map((s) => s.id), ...APPS.map((a) => a.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only uses statuses and surfaces the UI knows how to render', () => {
    for (const s of SERVICES) {
      expect(KNOWN_STATUSES.has(s.status), s.id).toBe(true);
      if (s.surface) expect(KNOWN_SURFACES.has(s.surface), s.id).toBe(true);
    }
    for (const a of APPS) expect(KNOWN_SURFACES.has(a.surface), a.id).toBe(true);
  });

  it('places every app in a declared layer', () => {
    const layers = new Set(LAYERS.map((l) => l.id));
    for (const a of APPS) expect(layers.has(a.layer), a.id).toBe(true);
  });

  it('draws a layered glyph for every app', () => {
    for (const a of APPS) expect(APP_GLYPHS[a.id], a.id).toBeDefined();
  });

  it('keeps Learn free at /learn and every product live', () => {
    expect(SERVICES.find((s) => s.id === 'learn')).toMatchObject({
      status: 'free',
      appPath: '/learn',
    });
    expect(SERVICES.find((s) => s.id === 'erp')).toMatchObject({ status: 'live' });
    expect(SERVICES.filter((s) => s.status === 'soon')).toEqual([]);
  });

  it('resolves every product and app to its own route on linearbits.com', () => {
    const prefix = { app: 'learn', job: 'jobs', erp: 'erp' } as const;
    for (const entry of [...SERVICES, ...APPS]) {
      const href = resolveSurfaceHref(entry.surface, entry.appPath, PUBLIC_URLS);
      const root = prefix[entry.surface ?? 'app'];
      expect(href, entry.id).toMatch(new RegExp(`^https://linearbits\\.com/${root}(/|$)`));
    }
  });

  it('opens ERP apps on their public module tours so visitors need no workspace', () => {
    for (const app of APPS.filter((a) => a.layer === 'erp')) {
      expect(app.appPath, app.id).toMatch(/^\/product\/[a-z-]+$/);
    }
  });

  it('carries no retired products in any copy', () => {
    const copy = JSON.stringify({
      COMPANY,
      SERVICES,
      APPS,
      LAYERS,
      STEPS,
      FAQ,
    });
    expect(copy).not.toMatch(
      /Open News|epocTime|Cronform|Team Room|Planning Poker|Games|Dojo|Vim|arcade/i,
    );
  });

  it('uses the same product names and descriptions in the menu and the shared launcher', () => {
    expect(LAYERS.map((layer) => layer.product)).toEqual([
      'LinearBits Learn',
      'Linear Jobs',
      'Linear ERP',
    ]);
    for (const { layer, product } of layerStacks(SERVICES)) {
      expect(product.name).toBe(layer.product);
      expect(product.tagline).toBe(layer.blurb);
    }
  });

  it('distinguishes Pro from ERP and leaves rates to the live pricing catalog', () => {
    expect(SERVICES.find((s) => s.id === 'job')).toMatchObject({
      name: 'Linear Jobs',
      status: 'free',
    });
    expect(FAQ.find((entry) => entry.q.includes('ERP'))?.a).toContain(
      'its own workspace and subscription',
    );
    expect(FAQ.find((entry) => entry.q.includes('does Pro'))?.a).toContain('AI Apply');
    expect(JSON.stringify({ FAQ, SERVICES })).not.toMatch(/\$\d/);
    expect(COMPANY.email).toBe('hello@linearbits.com');
  });
});
