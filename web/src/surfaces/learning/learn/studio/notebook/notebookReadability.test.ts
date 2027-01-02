// @vitest-environment node

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readCssBundle(url: URL): string {
  return readFileSync(url, 'utf8').replace(
    /^\s*@import\s+['"](\.\/[^'"]+)['"];\s*$/gm,
    (_m, rel: string) => (rel === './tokens.css' ? '' : readCssBundle(new URL(rel, url))),
  );
}

const lessonCss = readCssBundle(new URL('./notebook-skin.css', import.meta.url));
const lessonSurfaceCss = readCssBundle(new URL('../lesson-surface.css', import.meta.url));
const problemCss = readCssBundle(new URL('./problem/notebook-problem.css', import.meta.url));
const runCss = readCssBundle(new URL('../../../../../styles/typealong.css', import.meta.url));
const criticalCss = readCssBundle(
  new URL('../../../../../styles/learn-dashboard-critical.css', import.meta.url),
);
const memoryWidgetCss = readCssBundle(
  new URL('../../../panels/problem/aside-widgets/ProblemMemoryWidgets.css', import.meta.url),
);
const themeCss = readCssBundle(new URL('../../../../../styles/theme.css', import.meta.url));
const studioCss = readCssBundle(new URL('../../../../../styles/learn-studio.css', import.meta.url));

describe('notebook readability contract', () => {
  it('keeps masthead and chip labels at 12px or larger', () => {
    expect(lessonCss).toMatch(/\.nb-chip\s*\{[\s\S]*?font-size:\s*max\(0\.75rem,/);
    expect(lessonCss).toMatch(/\.nb-masthead__eyebrow\s*\{[\s\S]*?font-size:\s*max\(0\.75rem,/);
    expect(lessonCss).toMatch(
      /\.nb-masthead__pager \.studio-command__pager-label\s*\{[\s\S]*?font-size:\s*max\(0\.75rem,/,
    );
    expect(problemCss).toMatch(
      /\.nb-masthead__pager[\s\S]*?\.studio-command__pager-label\s*\{[\s\S]*?font-size:\s*max\(0\.75rem,/,
    );
    expect(problemCss).toMatch(
      /\.overview-book-crumb\.studio-item-crumb\s*\{[\s\S]*?font-size:\s*max\(0\.75rem,/,
    );
    expect(problemCss).toMatch(
      /\.overview-book-crumb-bar__guide \.problem-brief-guided__toggle,[\s\S]*?\.overview-book-crumb-bar__appearance\s*\{[\s\S]*?font-size:\s*max\(0\.75rem,/,
    );
    expect(problemCss).toMatch(/\.studio-status-chip\s*\{[\s\S]*?font-size:\s*max\(0\.75rem,/);
    expect(problemCss).toMatch(/\.example-io-node__label\s*\{[\s\S]*?font-size:\s*max\(0\.75rem,/);
  });

  it('keeps notebook lesson prose and the editor at 13px or larger', () => {
    expect(lessonCss).toMatch(/\.lesson-prose,[\s\S]*?font-size:\s*max\(0\.8125rem,/);
    expect(lessonCss).toMatch(/\.cm-editor\s*\{[\s\S]*?font-size:\s*max\(0\.8125rem,/);
  });

  it('lets the problem brief follow the panel type ladder', () => {
    expect(problemCss).toMatch(
      /\.problem-brief-timeline__text\s*\{[\s\S]*?font-size:\s*max\(0\.8125rem,\s*var\(--pp-fs-body\)\);/,
    );
    expect(problemCss).toMatch(
      /\.problem-brief-timeline__text\s*\{[\s\S]*?line-height:\s*var\(--pp-lh-body, 1\.38\);/,
    );
    expect(problemCss).toMatch(
      /data-brief-kind='description'[\s\S]*?font-size:\s*max\(0\.8125rem,\s*var\(--pp-fs-body\)\);[\s\S]*?line-height:\s*var\(--pp-lh-body, 1\.38\);/,
    );
    expect(problemCss).toMatch(
      /\.example-io-node\s*\{[\s\S]*?font-size:\s*max\(0\.8125rem,\s*var\(--pp-fs-body\)\);/,
    );
    expect(problemCss).toMatch(
      /\.problem-brief-timeline__code\s*\{[\s\S]*?font-size:\s*max\(0\.8125rem,\s*var\(--pp-fs-code\)\);/,
    );
    expect(problemCss).not.toMatch(
      /@container problem-book \(max-width: 1799px\)[\s\S]*?\.nb-masthead__summary\s*\{[^}]*display:\s*none/,
    );
    expect(studioCss).not.toMatch(/problem-learning-meta__chip-key\s*\{[^}]*display:\s*none/);
    expect(studioCss).not.toMatch(
      /@container problem-book \(max-width: 900px\)[\s\S]{0,800}?\.problem-brief-timeline__text\s*\{[^}]*font-size:/,
    );
    expect(studioCss).not.toMatch(
      /@container problem-book \(min-width: 901px\) and \(max-width: 1799px\)/,
    );
  });

  it('keeps Run Studio masthead, controls, and status labels at 12px or larger', () => {
    for (const selector of [
      '.tal-run__problem-info-meta .studio-status-chip',
      '.tal-run__problem-info-ask',
      '.tal-run__ctrl',
      '.tal-run-tools__status',
      '.tal-run-tools__chip',
      '.tal-run__case-tab',
      '.tal-run__pane-head',
      '.tal-run__expected-peek-btn',
      '.tal-run__console-tab',
    ]) {
      const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      expect(runCss, selector).toMatch(
        new RegExp(`${escaped}[\\s\\S]*?font-size:\\s*(?:max\\(0\\.75rem,|var\\(--run-text\\))`),
      );
    }
    expect(runCss).toMatch(/--run-text:\s*max\(0\.75rem,/);

    expect(runCss).toMatch(/\.tal-run__case-tab > small\s*\{[\s\S]*?font-size:\s*0\.75rem;/);
    expect(runCss).toMatch(
      /\.tal-run__case-dropdown-trigger\s*\{[\s\S]*?font-size:\s*max\(0\.75rem,/,
    );
    // Its label only shows on the stacked layout, at the size the trigger sets.
    expect(runCss).toMatch(
      /\.tal-run__rail \.tal-run__popover-trigger\s*\{[^}]*font-size:\s*var\(--run-text\);/,
    );
    expect(runCss).toMatch(/\.tal-surface:hover \.tal-copy-code/);
  });

  it('reserves the desktop sample-code widget while deferred editor styles settle', () => {
    expect(criticalCss).toMatch(
      /@media \(min-width: 1024px\)[\s\S]*?\[data-widget-id='sample-code'\]:first-child[\s\S]*?min-height:\s*min\(29rem,/,
    );
    expect(memoryWidgetCss).toMatch(
      /\.problem-memory-widget-loading\s*\{[\s\S]*?min-height:\s*19rem;/,
    );
  });

  it('splits Scene Book and sample-code across the facing notebook leaf', () => {
    expect(memoryWidgetCss).toMatch(
      /\.aside-widget-deck__page:has\(\.two-sum-memory-widget\)[\s\S]*?\.aside-widget-deck__slot[\s\S]*?flex:\s*0 0 auto;/,
    );
    expect(memoryWidgetCss).toMatch(
      /\[data-aside-stack='scene-code'\][\s\S]*?grid-template-rows:\s*minmax\(14rem, 3fr\) minmax\(12rem, 2fr\);/,
    );
    expect(memoryWidgetCss).toMatch(
      /\[data-aside-stack='scene-code'\][\s\S]*?\[data-widget-id='memory-scene'\][\s\S]*?clip-path:\s*inset\(0\);/,
    );
    expect(memoryWidgetCss).toMatch(
      /\.aside-widget-deck__slot\[data-widget-id='sample-code'\][\s\S]*?min-height:\s*0;[\s\S]*?overflow:\s*hidden;/,
    );
    expect(memoryWidgetCss).toMatch(
      /:has\(\s*\.aside-widget-deck__slot:nth-child\(3\)\s*\)[\s\S]*?\.aside-widget-deck__slot:has\(\.two-sum-memory-scene\)[\s\S]*?flex:\s*0 0 auto;[\s\S]*?overflow:\s*hidden;/,
    );
    expect(memoryWidgetCss).toMatch(
      /:not\(:has\(\[data-widget-id='sample-code'\]\)\)[\s\S]*?\.aside-widget-deck__slot:has\(\.two-sum-memory-scene\)[\s\S]*?flex:\s*1 1 auto;/,
    );
    expect(memoryWidgetCss).toMatch(
      /illustration-photo-gallery__scene-frame[\s\S]*?max-height:\s*none;[\s\S]*?aspect-ratio:\s*320\s*\/\s*220;/,
    );
    expect(memoryWidgetCss).toMatch(
      /:has\(\.aside-widget-deck__slot:nth-child\(3\)\)[\s\S]*?\.tal-surface[\s\S]*?max-height:\s*min\(22rem, 55vh\);/,
    );
    expect(memoryWidgetCss).toMatch(
      /:is\(\[data-aside-stack='code'\],\s*\[data-aside-stack='scene-code'\]\)[\s\S]*?\[data-widget-id='sample-code'\][\s\S]*?\.tal-surface\s*\{[\s\S]*?flex:\s*1 1 auto;[\s\S]*?min-height:\s*0;[\s\S]*?overflow:\s*auto;/,
    );
    expect(memoryWidgetCss).toMatch(
      /:is\(\[data-aside-stack='code'\],\s*\[data-aside-stack='scene-code'\]\)[\s\S]*?\[data-widget-id='sample-code'\][\s\S]*?\.tal-snippet__run-dock\s*\{[\s\S]*?position:\s*static;/,
    );
    expect(themeCss).toMatch(/\.problem-aside-sample-code__snippet\s*\{[\s\S]*?min-height:\s*0;/);
    expect(themeCss).not.toMatch(
      /\.problem-aside-sample-code__snippet\s*\{[\s\S]*?min-height:\s*min\(56rem/,
    );
  });

  it('ships editor palettes with Type-along', () => {
    expect(runCss).toMatch(/:root\s*\{[\s\S]*?--tal-fg:\s*#d4d4d4;[\s\S]*?--tal-kw:\s*#569cd6;/);
    expect(runCss).toMatch(/\.tal-root\[data-contrast='1'\]\s*\{[\s\S]*?--tal-fg:\s*#f4f4f4;/);
    expect(runCss).toMatch(
      /data-book-theme='paper'\] \.tal-root\[data-contrast='1'\][\s\S]*?--tal-fg:\s*#0a0a0a;/,
    );
    expect(runCss).toMatch(
      /data-book-theme='gray'\] \.tal-root\[data-contrast='1'\][\s\S]*?--tal-fg:\s*#0a0a0a;/,
    );
    expect(runCss).toMatch(
      /data-book-theme='night'\] \.tal-root\[data-contrast='1'\][\s\S]*?--tal-fg:\s*#f4f4f4;/,
    );
  });

  it('shares the problem-book folio with the chips row on a narrow sheet', () => {
    expect(problemCss).toMatch(
      /@container problem-book \(max-width: 1799px\)[\s\S]*?\.problem-book-masthead\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\) minmax\(0, min\(22rem, 42%\)\);/,
    );
    expect(problemCss).toMatch(
      /@container problem-book \(max-width: 1799px\)[\s\S]*?\.nb-masthead__headline\s*\{\s*grid-column:\s*1;/,
    );
    expect(problemCss).toMatch(
      /@container problem-book \(max-width: 1799px\)[\s\S]*?\.nb-masthead__folio\s*\{[\s\S]*?grid-column:\s*2;[\s\S]*?grid-row:\s*2;/,
    );
    expect(problemCss).toMatch(
      /@container problem-book \(max-width: 1799px\)[\s\S]*?\.problem-book-masthead:not\(:has\(\.problem-book-masthead__meta\)\)[\s\S]*?\.nb-masthead__folio\s*\{[\s\S]*?grid-row:\s*1;/,
    );
  });

  it('keeps mid-width problem chips inside the masthead clip', () => {
    const start = problemCss.indexOf(
      '@container problem-book (min-width: 761px) and (max-width: 1799px)',
    );
    const band = problemCss.slice(start, problemCss.indexOf('/* ---- section shelf', start));
    expect(band).toContain('top: auto;');
    expect(band).not.toContain('nb-masthead-row-lift');
    expect(band).toMatch(/\.nb-masthead__title-actions\s*\{[\s\S]*?margin-top:\s*0;/);
    expect(band).toMatch(
      /\.problem-book-masthead__meta\s*\{[\s\S]*?flex-wrap:\s*wrap;[\s\S]*?overflow:\s*visible;/,
    );
    expect(band).toMatch(
      /\.problem-learning-meta__complexity-wrap\s*\{[\s\S]*?flex:\s*0 0 auto;[\s\S]*?min-width:\s*max-content;/,
    );
    expect(band).toMatch(
      /\.problem-book-masthead__meta\s*>\s*\.problem-learning-meta__scope\s*\{[\s\S]*?flex:\s*0 0 100%;/,
    );
  });

  it('keeps the problem-book memory-room chip and company overflow inside the brief leaf', () => {
    expect(problemCss).toMatch(/\.nb-masthead__headline\s*\{[\s\S]*?flex-wrap:\s*nowrap;/);
    expect(problemCss).toMatch(/\.nb-masthead__title-actions\s*\{[\s\S]*?flex-wrap:\s*nowrap;/);
    expect(problemCss).toMatch(
      /\.nb-masthead__title-actions[\s\S]*?\.problem-book-masthead__scene\.problem-memory-room-button\s*\{[\s\S]*?width:\s*1\.35rem;[\s\S]*?height:\s*1\.35rem;/,
    );
    expect(problemCss).toMatch(
      /@container problem-book \(min-width: 1800px\)[\s\S]*?\.nb-masthead__title-actions[\s\S]*?\.problem-book-masthead__scene\.problem-memory-room-button[\s\S]*?min-width:\s*2\.25rem;[\s\S]*?min-height:\s*2\.25rem;/,
    );
    expect(problemCss).toMatch(
      /\.problem-book-masthead__companies\.company-interview-tags\s*\{[\s\S]*?max-width:\s*100%;/,
    );
    expect(problemCss).toMatch(
      /\.problem-book-masthead__companies\.company-interview-tags[\s\S]*?\.company-interview-tags__overflow\s*\{[\s\S]*?min-width:\s*1\.35rem;[\s\S]*?min-height:\s*1\.35rem;/,
    );
  });

  it('keeps the lesson-book memory-room chip a compact icon against .nb-chip padding', () => {
    expect(lessonCss).toMatch(
      /\.problem-memory-room-button\.nb-chip\s*\{[\s\S]*?width:\s*1\.55rem;[\s\S]*?height:\s*1\.55rem;[\s\S]*?padding:\s*0;/,
    );
    expect(lessonCss).toMatch(
      /\.nb-masthead__title-actions[\s\S]*?\.lesson-book-masthead__scene\.problem-memory-room-button\s*\{[\s\S]*?width:\s*1\.35rem;[\s\S]*?height:\s*1\.35rem;/,
    );
  });

  it('keeps the notebook type-along on the right page beside the brief', () => {
    expect(studioCss).toMatch(
      /@container problem-book \(min-width: 761px\)[\s\S]*?\.problem-panel__columns\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\) minmax\(0, 1fr\);[\s\S]*?column-gap:\s*var\(--book-gutter-w, 1\.75rem\);/,
    );
    expect(studioCss).toMatch(
      /@container problem-book \(max-width: 760px\)[\s\S]*?\.problem-panel--columns \.problem-panel__column\s*\{[\s\S]*?height:\s*auto;/,
    );
    expect(problemCss).toMatch(
      /@container problem-book \(max-width: 760px\)[\s\S]*?\.overview-book-spread__gutter\s*\{[\s\S]*?display:\s*none;/,
    );
    expect(problemCss).toMatch(
      /@container problem-book \(min-width: 1800px\)[\s\S]*?\.problem-panel__column--brief\s*\{[\s\S]*?grid-column:\s*1;/,
    );
    expect(problemCss).toMatch(
      /@container problem-book \(min-width: 1800px\)[\s\S]*?\.problem-panel__column--aside\s*\{[\s\S]*?grid-column:\s*2;/,
    );
    const deckRule = problemCss.match(
      /\.problem-panel__column--aside\s*>\s*\.aside-widget-deck\s*\{([^}]*)\}/,
    )?.[1];
    expect(deckRule).toContain('width: 100%;');
    expect(deckRule).toContain('flex: 1 1 auto;');
    expect(deckRule).toContain('overflow-y: auto;');
    expect(deckRule).toContain('transform: none;');
  });

  it('keeps the two-leaf notebook body at 1:1 without scale transforms or CSS zoom', () => {
    const block = problemCss.match(
      /@container problem-book \(min-width: 761px\) and \(max-width: 1799px\) \{([\s\S]*?)\n\}/,
    )?.[1];
    expect(block).toBeDefined();
    expect(problemCss).not.toMatch(/--nb-leaf-scale:/);
    expect(problemCss).not.toMatch(
      /\.problem-panel--columns\s*>\s*\.problem-panel__columns\s*\{[\s\S]*?transform:\s*scale\(/,
    );
    expect(problemCss).not.toMatch(/^\s*zoom:/m);
  });

  it('allocates a dedicated non-overlapping track or row for the lesson masthead pager across widths', () => {
    // Wide facing spreads (> 64rem): 3-column grid puts the binding pager in
    // its own center column between col 1 (left leaf) and col 3 (right leaf).
    expect(lessonSurfaceCss).toMatch(
      /\.lesson-surface--book-pages \.lesson-topbar__inner--book\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\) auto minmax\(0, 1fr\);/,
    );
    expect(lessonSurfaceCss).toMatch(
      /\.lesson-surface--book-pages \.lesson-book-masthead__leaf--right\s*\{[\s\S]*?grid-column:\s*3;[\s\S]*?grid-row:\s*1;/,
    );
    expect(lessonSurfaceCss).toMatch(
      /\.lesson-surface--book-pages \.lesson-book-masthead__binding\s*\{[\s\S]*?grid-column:\s*2;[\s\S]*?grid-row:\s*1;/,
    );
    expect(lessonSurfaceCss).toMatch(
      /\.lesson-surface--book-pages \.lesson-book-masthead__binding:empty\s*\{\s*display:\s*none;\s*\}/,
    );

    // Mid-width facing spreads (48rem < width <= 64rem, e.g. 795px Safari):
    // both leaves keep full 1fr tracks on row 1 and the pager drops to row 2.
    const midIdx = lessonSurfaceCss.indexOf('@container lesson-surface (max-width: 64rem)');
    const narrowIdx = lessonSurfaceCss.indexOf('@container lesson-surface (max-width: 48rem)');
    expect(midIdx).toBeGreaterThan(-1);
    expect(narrowIdx).toBeGreaterThan(midIdx);

    const midBand = lessonSurfaceCss.slice(midIdx, narrowIdx);
    expect(midBand).toMatch(
      /\.lesson-topbar__inner--book\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0, 1fr\) minmax\(0, 1fr\);/,
    );
    expect(midBand).toMatch(/\.lesson-book-masthead__leaf--right\s*\{[\s\S]*?grid-column:\s*2;/);
    expect(midBand).toMatch(
      /\.lesson-book-masthead__binding\s*\{[\s\S]*?grid-column:\s*1 \/ -1;[\s\S]*?grid-row:\s*2;/,
    );
  });

  it('uses the spread pages as a unified scrollport on narrow lesson screens', () => {
    const narrowIdx = lessonSurfaceCss.indexOf('@container lesson-surface (max-width: 48rem)');
    expect(narrowIdx).toBeGreaterThan(-1);
    const narrowBand = lessonSurfaceCss.slice(narrowIdx);
    expect(narrowBand).toMatch(
      /\.lesson-surface--book-pages \.overview-book-spread__pages\s*\{[\s\S]*?overflow-y:\s*auto;/,
    );
    expect(narrowBand).toMatch(
      /\.lesson-surface--book-pages \.lesson-surface__scroll\s*\{[\s\S]*?overflow:\s*visible;/,
    );
    expect(narrowBand).toMatch(
      /\.lesson-surface--book-pages \.lesson-guide--book-fallback\s*\{[\s\S]*?position:\s*relative;[\s\S]*?overflow:\s*hidden;/,
    );
  });
});
