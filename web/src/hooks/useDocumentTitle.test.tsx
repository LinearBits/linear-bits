// @vitest-environment happy-dom

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { seoRoute } from '@/lib/seo';
import { PLATFORM_TITLE } from '@/lib/seo/site';
import { DEFAULT_DOCUMENT_TITLE, useDocumentTitle, usePageSeo } from './useDocumentTitle';
import { useSeoRoute } from './useSeoRoute';

function TitledRoute() {
  useDocumentTitle('Profile · LinearBits');
  return null;
}

function getMetaContent(selector: string): string | null {
  return document.head.querySelector(selector)?.getAttribute('content') ?? null;
}

describe('useDocumentTitle', () => {
  it('restores the app title when an in-app route unmounts', () => {
    document.title = DEFAULT_DOCUMENT_TITLE;
    const view = render(<TitledRoute />);

    expect(document.title).toBe('Profile · LinearBits');
    view.unmount();
    // Unmounting restores what a cold load of '/' shows: the platform head.
    expect(document.title).toBe(PLATFORM_TITLE);
  });

  it('marks the page noindex', () => {
    const view = render(<TitledRoute />);
    expect(getMetaContent('meta[name="robots"]')).toBe('noindex,nofollow');
    view.unmount();
  });
});

describe('usePageSeo', () => {
  function IndexablePricingRoute() {
    usePageSeo({
      title: 'Pricing · LinearBits',
      description: 'Plans and pricing.',
      path: '/pricing',
      robots: 'index,follow',
    });
    return null;
  }

  it('sets description and robots for indexable routes', () => {
    document.title = DEFAULT_DOCUMENT_TITLE;
    const view = render(<IndexablePricingRoute />);

    expect(document.title).toBe('Pricing · LinearBits');
    expect(getMetaContent('meta[name="description"]')).toBe('Plans and pricing.');
    expect(getMetaContent('meta[name="robots"]')).toBe('index,follow');
    view.unmount();
    // Unmounting restores what a cold load of '/' shows: the platform head.
    expect(document.title).toBe(PLATFORM_TITLE);
  });
});

describe('usePageSeo structured data', () => {
  function graphOf(): { '@graph': { '@type': string }[] } | null {
    const script = document.head.querySelector('script[data-page-seo]');
    return script?.textContent ? JSON.parse(script.textContent) : null;
  }

  function FaqRoute({ question }: { question: string }) {
    usePageSeo({
      title: 'FAQ · LinearBits',
      path: '/faq',
      robots: 'index,follow',
      structuredData: [
        { '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: question }] },
      ],
    });
    return null;
  }

  it('publishes the route nodes alongside the site-wide entities', () => {
    const view = render(<FaqRoute question="What is this?" />);
    const types = graphOf()?.['@graph'].map((node) => node['@type']);
    expect(types).toEqual(['Organization', 'WebSite', 'FAQPage']);
    view.unmount();
  });

  it('clears the route graph on unmount so the next page cannot inherit it', () => {
    const view = render(<FaqRoute question="What is this?" />);
    expect(graphOf()).not.toBeNull();
    view.unmount();
    expect(graphOf()).toBeNull();
  });

  it('rewrites the graph when its content changes', () => {
    const view = render(<FaqRoute question="First?" />);
    view.rerender(<FaqRoute question="Second?" />);
    expect(JSON.stringify(graphOf())).toContain('Second?');
    expect(JSON.stringify(graphOf())).not.toContain('First?');
    view.unmount();
  });

  it('does not emit a graph tag for a route that declares no nodes', () => {
    const view = render(<TitledRoute />);
    expect(graphOf()).toBeNull();
    view.unmount();
  });
});

describe('useSeoRoute', () => {
  function MapRoute() {
    useSeoRoute('learn-map', ({ origin, route }) => [
      { '@type': 'WebPage', '@id': `${origin}${route.path}#webpage` },
    ]);
    return null;
  }

  it('takes title, description, and canonical from the route table', () => {
    const view = render(<MapRoute />);
    const route = seoRoute('learn-map');
    expect(document.title).toBe(route.title);
    expect(getMetaContent('meta[name="description"]')).toBe(route.description);
    expect(getMetaContent('meta[name="robots"]')).toBe('index,follow');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toContain(
      route.path,
    );
    view.unmount();
  });

  it('hands the builder an origin it can anchor @ids to', () => {
    const view = render(<MapRoute />);
    const script = document.head.querySelector('script[data-page-seo]');
    const page = JSON.parse(script!.textContent!)['@graph'].at(-1) as { '@id': string };
    expect(page['@id']).toMatch(/^https?:\/\/.+\/learn\/map#webpage$/);
    view.unmount();
  });
});
