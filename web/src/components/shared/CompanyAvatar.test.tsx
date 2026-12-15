// @vitest-environment happy-dom

import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { INTERVIEW_COMPANIES } from '@/content/interviewCompanies';
import sources from './company-logos/sources.json';
import { CompanyAvatar } from './CompanyAvatar';

const companyLogoSources = import.meta.glob<string>('./company-logos/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

afterEach(cleanup);

describe('CompanyAvatar', () => {
  it('has reviewed artwork for every interview company', () => {
    expect(sources.assets.map((asset) => asset.companyId).sort()).toEqual(
      INTERVIEW_COMPANIES.map((company) => company.id).sort(),
    );
  });

  it.each(INTERVIEW_COMPANIES)(
    'renders the local $name logo without duplicate accessible text',
    (company) => {
      const { container } = render(<CompanyAvatar company={company} />);
      const avatar = container.firstElementChild;
      const logo = container.querySelector('img');
      expect(avatar?.getAttribute('aria-hidden')).toBe('true');
      expect(avatar?.textContent).toBe('');
      expect(logo?.getAttribute('src')).toContain(`/company-logos/${company.id}.svg`);
      expect(logo?.getAttribute('src')).not.toMatch(/^(?:https?:|data:|\/\/)/);
      expect(logo?.getAttribute('alt')).toBe('');
      expect(logo?.getAttribute('width')).toBe('24');
      expect(logo?.getAttribute('height')).toBe('24');
    },
  );

  it.each(sources.assets)('ships a self-contained, attributed $companyId SVG', (asset) => {
    const source = companyLogoSources[`./company-logos/${asset.file}`];
    if (!source) throw new Error(`Missing company artwork: ${asset.file}`);
    expect(createHash('sha256').update(source).digest('hex')).toBe(asset.sha256);
    expect(asset.source).toMatch(/^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\/[a-f0-9]{40}\//);
    const document = new DOMParser().parseFromString(source, 'image/svg+xml');
    expect(document.querySelector('parsererror')).toBeNull();
    expect(document.documentElement.tagName).toBe('svg');
    expect(document.documentElement.getAttribute('viewBox')).toMatch(/^0 0 [\d.]+ [\d.]+$/);
    expect(document.querySelector('script, foreignObject, iframe, image, animate, set')).toBeNull();
    for (const element of document.querySelectorAll('*')) {
      for (const attribute of element.attributes) {
        expect(attribute.name).not.toMatch(/^on/i);
        if (attribute.localName === 'href') expect(attribute.value).toMatch(/^#/);
        for (const reference of attribute.value.matchAll(/url\(([^)]+)\)/g)) {
          expect(reference[1]).toMatch(/^#/);
        }
      }
    }
  });
});
