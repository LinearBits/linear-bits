import { describe, expect, it } from 'vitest';
import {
  parseSearchString,
  searchForAppPage,
  searchWithoutShareParams,
  shareRewriteKeeps,
  SHARE_QUERY_KEYS,
} from './shareQuery';

describe('shareQuery', () => {
  it('lists all studio share query keys', () => {
    expect(SHARE_QUERY_KEYS).toContain('tab');
    expect(SHARE_QUERY_KEYS).toContain('drill');
    expect(SHARE_QUERY_KEYS).toContain('track');
    expect(SHARE_QUERY_KEYS).toContain('page');
  });

  it('strips share keys but keeps embed and state', () => {
    const next = searchWithoutShareParams(
      '?item=two-sum&tab=recall&drill=type&embed=1&state=abc&page=gallery',
    );
    expect(next).toBe('?embed=1&state=abc');
    expect(next).not.toContain('item=');
    expect(next).not.toContain('tab=');
    expect(next).not.toContain('drill=');
    expect(next).not.toContain('page=');
  });

  it('keeps every value of a repeated non-share param', () => {
    expect(searchWithoutShareParams('?item=two-sum&ref=a&ref=b')).toBe('?ref=a&ref=b');
  });

  it('returns empty string when only share keys were present', () => {
    expect(searchWithoutShareParams('?item=two-sum&mode=learn')).toBe('');
  });

  it('does not carry Rooms or Articles filters into another page', () => {
    expect(
      searchForAppPage('?palace=algorithms-quest&room=q-two-pointers&embed=1', 'articles'),
    ).toBe('?embed=1');
    expect(
      searchForAppPage('?series=spatial-mind&tag=memory&q=palace&sort=newest', 'rooms-studio'),
    ).toBe('');
  });

  it('does not carry the renamed Rooms chamber, Articles topic, or Scratch filters elsewhere', () => {
    expect(searchForAppPage('?palace=algorithms-quest&chamber=q-two-pointers', 'learn')).toBe('');
    expect(searchForAppPage('?topic=Memory+science&embed=1', 'rooms-studio')).toBe('?embed=1');
    expect(searchForAppPage('?tag=dp&q=heap&sort=title', 'learn')).toBe('');
    expect(searchForAppPage('?item=two-sum&tag=dp&sort=title', 'workspace', 'scratch')).toBe(
      '?item=two-sum',
    );
    expect(searchForAppPage('?item=two-sum&tag=dp', 'workspace', 'workspace')).toBe(
      '?item=two-sum&tag=dp',
    );
  });

  it('keeps page overlays on their page and chrome overlays everywhere', () => {
    const open = '?item=two-sum&anim=two-sum&memroom=two-sum&scratch=s1&game=vim&level=v2';
    expect(searchForAppPage(open, 'workspace', 'workspace')).toBe(open);
    expect(searchForAppPage(open, 'workspace', 'learn')).toBe(
      '?item=two-sum&scratch=s1&game=vim&level=v2',
    );
    expect(searchForAppPage('?house=map&settings=account', 'learn', 'memory-rooms')).toBe(
      '?settings=account',
    );
    expect(searchForAppPage('?house=map', 'memory-rooms', 'memory-rooms')).toBe('?house=map');
  });

  it('keeps one-shot params only on the pages that read them', () => {
    expect(searchForAppPage('?recall=1', 'articles')).toBe('?recall=1');
    expect(searchForAppPage('?recall=1&embed=1', 'learn')).toBe('?embed=1');
    expect(searchForAppPage('?poker=ABCD&tool=retro', 'interview')).toBe('?poker=ABCD&tool=retro');
    expect(searchForAppPage('?poker=ABCD&tool=retro', 'learn')).toBe('');
    expect(searchForAppPage('?pattern=two-pointers', 'onboarding')).toBe('?pattern=two-pointers');
    expect(searchForAppPage('?pattern=two-pointers', 'plans')).toBe('');
    expect(searchForAppPage('?item=two-sum&addProblem=x', 'workspace')).toBe(
      '?item=two-sum&addProblem=x',
    );
    expect(searchForAppPage('?item=two-sum&pattern=x', 'workspace')).toBe('?item=two-sum');
  });

  it('strips checkout markers and snapshots on hub pages but keeps them on profile', () => {
    expect(searchForAppPage('?billing=success&credits=success&state=abc&embed=1', 'learn')).toBe(
      '?embed=1',
    );
    expect(searchForAppPage('?billing=success&item=two-sum&embed=1', 'profile')).toBe(
      '?billing=success&embed=1',
    );
    expect(searchForAppPage('?billing=success&state=abc', 'onboarding')).toBe('?billing=success');
    expect(searchForAppPage('?billing=success&state=abc', 'subscribed')).toBe('?billing=success');
    expect(searchForAppPage('?item=two-sum&state=abc', 'workspace')).toBe(
      '?item=two-sum&state=abc',
    );
  });

  it('keeps the study canvas on /interview through its own rewrites, and nowhere else', () => {
    expect(searchForAppPage('?view=ideas&canvas=two-sum', 'interview', 'workspace')).toBe(
      '?view=ideas&canvas=two-sum',
    );
    expect(searchForAppPage('?canvas=two-sum', 'workspace', 'interview')).toBe('');
    expect(shareRewriteKeeps('canvas', true, 'interview')).toBe(true);
    expect(shareRewriteKeeps('canvas', true, 'workspace')).toBe(false);
    expect(shareRewriteKeeps('canvas', false, 'interview')).toBe(false);
  });

  it('keeps the open MCP hub tab on the profile page only', () => {
    expect(searchForAppPage('?mcp=audit', 'profile', 'profile')).toBe('?mcp=audit');
    expect(searchForAppPage('?mcp=audit', 'plans', 'profile')).toBe('');
  });

  it('keeps the study canvas in browsers without Object.hasOwn', () => {
    const descriptor = Object.getOwnPropertyDescriptor(Object, 'hasOwn');
    Object.defineProperty(Object, 'hasOwn', { configurable: true, value: undefined });
    try {
      expect(shareRewriteKeeps('canvas', true, 'interview')).toBe(true);
      expect(shareRewriteKeeps('canvas', true, 'workspace')).toBe(false);
    } finally {
      if (descriptor) Object.defineProperty(Object, 'hasOwn', descriptor);
      else Reflect.deleteProperty(Object, 'hasOwn');
    }
  });

  it('keeps the Practice selection on plans and clears it on entry to the studio', () => {
    const search = '?practiceSet=company-meta&practiceView=sessions&mock=1';
    expect(searchForAppPage(search, 'plans', 'plans')).toBe(search);
    expect(searchForAppPage(search, 'workspace', 'plans')).toBe('');
  });

  it('keeps recall and map state on their own routes, including reloads', () => {
    const tour = '?pattern=two-sum&recallResult=correct';
    const map = '?recall=prep-arrays-two-sum&recallResult=correct';
    expect(searchForAppPage(tour, 'onboarding', 'onboarding')).toBe(tour);
    expect(searchForAppPage(map, 'course', 'course')).toBe(map);
    expect(searchForAppPage(map, 'plans', 'course')).toBe('');
    expect(searchForAppPage('?topic=python&graph=1', 'course', 'course')).toBe(
      '?topic=python&graph=1',
    );
    expect(searchForAppPage('?view=roadmap', 'course', 'course')).toBe('?view=roadmap');
  });

  it('keeps company loop params on /plans and skill tab on /tech without leaking off-page', () => {
    expect(shareRewriteKeeps('company', true, 'plans')).toBe(true);
    expect(shareRewriteKeeps('company', true, 'learn')).toBe(false);
    expect(shareRewriteKeeps('company', false, 'plans')).toBe(false);
    expect(shareRewriteKeeps('tab', true, 'tech')).toBe(true);
    expect(shareRewriteKeeps('tab', false, 'tech')).toBe(false);
    expect(shareRewriteKeeps('tab', true, 'learn')).toBe(false);

    // Leaving /learn/plans?company=google&level=mid drops both company and level unless game is open.
    expect(searchForAppPage('?company=google&level=mid', 'learn', 'plans')).toBe('');
    expect(searchForAppPage('?company=google&level=mid&game=vim', 'learn', 'plans')).toBe(
      '?level=mid&game=vim',
    );
    expect(searchForAppPage('?company=google&level=mid', 'plans', 'plans')).toBe(
      '?company=google&level=mid',
    );
  });

  it('parses search strings with or without leading question mark', () => {
    expect(parseSearchString('?item=two-sum').get('item')).toBe('two-sum');
    expect(parseSearchString('item=two-sum').get('item')).toBe('two-sum');
  });

  it('preserves Studio Library view=grouped across in-place workspace rewrites without leaking view=ideas', () => {
    expect(shareRewriteKeeps('view', true, 'workspace', true)).toBe(true);
    expect(shareRewriteKeeps('blind', true, 'workspace', true)).toBe(true);
    expect(shareRewriteKeeps('view', true, 'workspace', false)).toBe(false);
    expect(shareRewriteKeeps('view', false, 'workspace', true)).toBe(false);
    expect(searchForAppPage('?view=grouped', 'workspace', 'workspace')).toBe('?view=grouped');
    expect(searchForAppPage('?view=grouped', 'workspace', 'learn')).toBe('?view=grouped');
    expect(searchForAppPage('?view=ideas&canvas=two-sum', 'workspace', 'interview')).toBe('');
  });
});
