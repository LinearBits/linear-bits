// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serializePegSvg } from './pegSvgExport';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('standalone scene SVG export', () => {
  it('keeps gradient, shadow and clip references inside the exported document', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.innerHTML = `
      <defs>
        <linearGradient id="light"><stop id="light-stop" offset="0" /></linearGradient>
        <filter id="shadow"><feFlood id="shadow-color" /></filter>
        <clipPath id="frame"><rect width="240" height="240" /></clipPath>
      </defs>
      <path id="subject" d="M0 0h240v240H0Z" />`;
    const route = new URL('/learn/memory-alphabet?view=gallery', document.URL).href;
    vi.spyOn(document, 'URL', 'get').mockReturnValue(route);
    vi.stubGlobal('getComputedStyle', (element: Element) => {
      const properties: Record<string, Record<string, string>> = {
        subject: {
          fill: `url("${route}#light")`,
          stroke: 'url(#light)',
          filter: `url('${route}#shadow')`,
          'clip-path': `url(${route}#frame)`,
        },
        'light-stop': { 'stop-color': 'rgb(255, 224, 168)', 'stop-opacity': '0.8' },
        'shadow-color': { 'flood-color': 'rgb(23, 36, 58)', 'flood-opacity': '0.25' },
      };
      return { getPropertyValue: (property: string) => properties[element.id]?.[property] ?? '' };
    });

    const serialized = await serializePegSvg(svg, 'Sunlit room');
    const exported = new DOMParser().parseFromString(serialized, 'image/svg+xml');
    const subject = exported.getElementById('subject')!;
    expect(subject.getAttribute('fill')).toBe('url(#light)');
    expect(subject.getAttribute('stroke')).toBe('url(#light)');
    expect(subject.getAttribute('filter')).toBe('url(#shadow)');
    expect(subject.getAttribute('clip-path')).toBe('url(#frame)');
    expect(exported.getElementById('light-stop')?.getAttribute('stop-color')).toBe(
      'rgb(255, 224, 168)',
    );
    expect(exported.getElementById('light-stop')?.getAttribute('stop-opacity')).toBe('0.8');
    expect(exported.getElementById('shadow-color')?.getAttribute('flood-color')).toBe(
      'rgb(23, 36, 58)',
    );
    expect(exported.getElementById('shadow-color')?.getAttribute('flood-opacity')).toBe('0.25');
    expect(serialized).not.toContain('/learn/memory-alphabet');
  });

  it('does not redirect another document’s paint reference to a same-named local gradient', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.innerHTML = '<defs><linearGradient id="light" /></defs><path id="subject" />';
    vi.stubGlobal('getComputedStyle', (element: Element) => ({
      getPropertyValue: (property: string) =>
        element.id === 'subject' && property === 'fill'
          ? 'url("https://example.com/another.svg#light")'
          : '',
    }));
    const exported = new DOMParser().parseFromString(
      await serializePegSvg(svg, 'External paint'),
      'image/svg+xml',
    );
    expect(exported.getElementById('subject')?.getAttribute('fill')).toBe(
      'url("https://example.com/another.svg#light")',
    );
  });
});
