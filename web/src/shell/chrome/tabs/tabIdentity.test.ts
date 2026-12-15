import { afterEach, describe, expect, it } from 'vitest';
import {
  currentAppUrl,
  fallbackTitleForUrl,
  isTabbableUrl,
  sanitizeTabUrl,
  splitAppUrl,
  tabItemIdForUrl,
  tabKeyForUrl,
  tabSurfaceKindForUrl,
} from './tabIdentity';

describe('splitAppUrl', () => {
  it('splits path, query and hash', () => {
    expect(splitAppUrl('/learn/studio?item=two-sum#g/vim')).toEqual({
      pathname: '/learn/studio',
      search: '?item=two-sum',
      hash: '#g/vim',
    });
    expect(splitAppUrl('/learn')).toEqual({ pathname: '/learn', search: '', hash: '' });
    expect(splitAppUrl('/learn/dojo#g/vim')).toEqual({
      pathname: '/learn/dojo',
      search: '',
      hash: '#g/vim',
    });
  });

  it('keeps a question mark inside the hash out of the search', () => {
    expect(splitAppUrl('/learn/scenes#p/two-sum?x=1').search).toBe('');
  });
});

describe('tabKeyForUrl', () => {
  it('keys a focused problem by its item, ignoring in-tab state', () => {
    const learn = tabKeyForUrl('/learn/studio?item=two-sum&focus=problem&mode=learn');
    expect(learn).toBe('workspace:item:two-sum');
    expect(tabKeyForUrl('/learn/studio?item=two-sum&mode=run&tab=recall')).toBe(learn);
    expect(tabKeyForUrl('/learn/studio?item=valid-parens')).not.toBe(learn);
  });

  it('keys a legacy duplicate item id as its curated twin', () => {
    expect(tabKeyForUrl('/learn/studio?item=prep-sliding-window-minimum-window-substring')).toBe(
      tabKeyForUrl('/learn/studio?item=minimum-window-substring-core'),
    );
  });

  it('separates the workspace surfaces that share the studio path', () => {
    expect(tabKeyForUrl('/learn/studio?focus=canvas&variant=interview')).toBe('workspace:canvas');
    expect(tabKeyForUrl('/learn/studio?page=gallery')).toBe('workspace:gallery');
    expect(tabKeyForUrl('/learn/studio')).toBe('workspace:gallery');
    expect(tabKeyForUrl('/learn/studio?track=interview-prep')).toBe(
      'workspace:track:interview-prep',
    );
    expect(tabKeyForUrl('/learn/studio?id=1.6')).toBe('workspace:id:1.6');
  });

  it('prefers the canvas over an item left in the query', () => {
    expect(tabKeyForUrl('/learn/studio?item=two-sum&focus=canvas')).toBe('workspace:canvas');
  });

  it('keys nested pages by their trailing segments', () => {
    expect(tabKeyForUrl('/learn/map')).toBe('course');
    expect(tabKeyForUrl('/learn/map/micro-coding-go')).toBe('course:micro-coding-go');
    expect(tabKeyForUrl('/learn/problems/two-sum-sorted')).toBe('problems:two-sum-sorted');
    expect(tabKeyForUrl('/learn/tech/kubernetes')).toBe('tech:kubernetes');
    expect(tabKeyForUrl('/experiments/memorize-dp')).toBe('experiments:memorize-dp');
    // Slide deck: every topic shares one tab so prev/next never forks the strip.
    expect(tabKeyForUrl('/learn/mind-maps')).toBe('mind-maps');
    expect(tabKeyForUrl('/learn/mind-maps/graphs')).toBe('mind-maps');
  });

  it('keeps nested experiment subroutes on one tab per lab section', () => {
    expect(tabKeyForUrl('/experiments/pattern-previews/nested-echo')).toBe(
      'experiments:pattern-previews/nested-echo',
    );
  });

  it('keeps the scene book on one tab while paging spreads', () => {
    // Slide deck: every `#p/{id}` shares one tab so turning pages never forks.
    expect(tabKeyForUrl('/learn/scenes')).toBe('scenes');
    expect(tabKeyForUrl('/learn/scenes#p/two-sum')).toBe('scenes');
    expect(tabKeyForUrl('/learn/scenes#p/valid-parens')).toBe('scenes');
  });

  it('keeps the memory house on one tab while walking rooms', () => {
    // The deep link is a hash body, so every room shares the page's own key —
    // walking door to door must never fork a tab per problem.
    expect(tabKeyForUrl('/learn/memory-rooms')).toBe('memory-rooms');
    expect(tabKeyForUrl('/learn/memory-rooms#p/two-sum')).toBe('memory-rooms');
    expect(tabKeyForUrl('/learn/memory-rooms#p/two-sum/vs/three-sum')).toBe('memory-rooms');
    expect(tabKeyForUrl('/learn/memory-rooms#p/two-sum/code')).toBe('memory-rooms');
  });

  it('keys hash surfaces by their leading hash segments', () => {
    expect(tabKeyForUrl('/learn/dojo#g/vim')).toBe('dojo:g/vim');
    // Levels are in-tab state: every vim level shares the vim tab.
    expect(tabKeyForUrl('/learn/dojo#g/vim/level-3')).toBe('dojo:g/vim');
    expect(tabKeyForUrl('/learn/dojo#g/sliding-window')).toBe('dojo:g/sliding-window');
  });

  it('ignores key=value hashes that carry no document identity', () => {
    expect(tabKeyForUrl('/learn/scenes#s=abc123')).toBe('scenes');
    expect(tabKeyForUrl('/learn/scenes#guestToken=xyz')).toBe('scenes');
  });

  it('keys flat pages by the page alone', () => {
    expect(tabKeyForUrl('/learn')).toBe('learn');
    expect(tabKeyForUrl('/learn/plans')).toBe('plans');
    expect(tabKeyForUrl('/interviews')).toBe('interviews');
    expect(tabKeyForUrl('/profile')).toBe('profile');
    expect(tabKeyForUrl('/store')).toBe('store');
    expect(tabKeyForUrl('/pricing')).toBe('pricing');
    expect(tabKeyForUrl('/calendly')).toBe('calendly');
  });

  it('refuses marketing, standalone and unknown surfaces', () => {
    for (const url of [
      '/home',
      '/',
      '/about',
      '/terms',
      '/privacy',
      '/learn/mobile',
      '/learn/mobile#track/interview-prep',
      '/book/ahmed/intro-call',
      '/manage/booking-code',
      '/reset-password',
      '/pages/system-design',
      '/nope',
    ]) {
      expect(tabKeyForUrl(url), url).toBeNull();
      expect(isTabbableUrl(url), url).toBe(false);
    }
  });

  it('accepts legacy top-level learn paths so a redirect never forks a tab', () => {
    expect(tabKeyForUrl('/plans')).toBe('plans');
    expect(tabKeyForUrl('/workspace?item=two-sum')).toBe('workspace:item:two-sum');
  });
});

describe('tabSurfaceKindForUrl', () => {
  const getItem = (id: string) => {
    if (id === 'two-pointers') return { kind: 'reading' };
    if (id === 'pattern-quiz') return { kind: 'quiz' };
    if (id === 'two-sum') return { kind: 'problem' };
    return undefined;
  };

  it('classifies studio catalog items by kind', () => {
    expect(tabSurfaceKindForUrl('/learn/studio?item=two-sum', getItem)).toBe('problem');
    expect(tabSurfaceKindForUrl('/learn/studio?item=two-pointers', getItem)).toBe('lesson');
    expect(tabSurfaceKindForUrl('/learn/studio?item=pattern-quiz', getItem)).toBe('quiz');
  });

  it('defaults unknown studio items to problem until the catalog resolves', () => {
    expect(tabSurfaceKindForUrl('/learn/studio?item=heap-sort')).toBe('problem');
    expect(tabSurfaceKindForUrl('/learn/studio?id=1.6')).toBe('problem');
  });

  it('treats hub and destination surfaces as pages', () => {
    expect(tabSurfaceKindForUrl('/learn')).toBe('page');
    expect(tabSurfaceKindForUrl('/learn/plans')).toBe('page');
    expect(tabSurfaceKindForUrl('/learn/studio')).toBe('page');
    expect(tabSurfaceKindForUrl('/learn/studio?page=gallery')).toBe('page');
    expect(tabSurfaceKindForUrl('/learn/studio?focus=canvas')).toBe('page');
    expect(tabSurfaceKindForUrl('/learn/tech/kubernetes')).toBe('page');
  });

  it('keeps the memory house a page so the tab keeps its own glyph', () => {
    expect(tabSurfaceKindForUrl('/learn/memory-rooms')).toBe('page');
    expect(tabSurfaceKindForUrl('/learn/memory-rooms#p/two-sum')).toBe('page');
  });

  it('marks a scene-book spread open on a problem', () => {
    expect(tabSurfaceKindForUrl('/learn/scenes#p/two-sum')).toBe('problem');
    expect(tabSurfaceKindForUrl('/learn/scenes')).toBe('page');
  });
});

describe('tabItemIdForUrl', () => {
  it('reads the item id from studio and scene URLs', () => {
    expect(tabItemIdForUrl('/learn/studio?item=two-sum&mode=run')).toBe('two-sum');
    expect(tabItemIdForUrl('/learn/scenes#p/valid-palindrome')).toBe('valid-palindrome');
    expect(tabItemIdForUrl('/learn')).toBeNull();
    // The room walk is not a studio document — it never claims an item id.
    expect(tabItemIdForUrl('/learn/memory-rooms#p/two-sum')).toBeNull();
  });
});

describe('fallbackTitleForUrl', () => {
  it('titleizes the identifying slug', () => {
    expect(fallbackTitleForUrl('/learn/studio?item=two-sum')).toBe('Two Sum');
    expect(fallbackTitleForUrl('/learn/tech/kubernetes')).toBe('Kubernetes');
    expect(fallbackTitleForUrl('/learn/map/micro-coding-go')).toBe('Micro Coding Go');
    expect(fallbackTitleForUrl('/learn/problems/two-sum-sorted')).toBe('Two Sum Sorted');
    expect(fallbackTitleForUrl('/experiments/pattern-previews/nested-echo')).toBe('Nested Echo');
    expect(fallbackTitleForUrl('/learn/mind-maps/linked-lists')).toBe('Linked Lists');
    expect(fallbackTitleForUrl('/learn/scenes#p/two-sum')).toBe('Two Sum');
    expect(fallbackTitleForUrl('/learn/memory-rooms#p/two-sum')).toBe('Two Sum');
    expect(fallbackTitleForUrl('/learn/memory-rooms#p/two-sum/code')).toBe('Two Sum');
    expect(fallbackTitleForUrl('/learn/dojo#g/vim/level-3')).toBe('Vim');
  });

  it('falls back to the page label when nothing identifies the document', () => {
    expect(fallbackTitleForUrl('/learn')).toBe('My Learning Studio');
    expect(fallbackTitleForUrl('/learn/plans')).toBe('Practice');
    expect(fallbackTitleForUrl('/learn/studio')).toBe('Studio');
    expect(fallbackTitleForUrl('/learn/studio?focus=canvas')).toBe('Canvas');
    expect(fallbackTitleForUrl('/learn/map')).toBe('Map');
    expect(fallbackTitleForUrl('/learn/mind-maps')).toBe('Mind maps');
    expect(fallbackTitleForUrl('/learn/memory-rooms')).toBe('Memory House');
    // One tab for the deck, but the slug still labels the open slide.
    expect(fallbackTitleForUrl('/learn/mind-maps/graphs')).toBe('Graphs');
    expect(fallbackTitleForUrl('/nope')).toBe('Page');
  });

  it('decodes percent-encoded segments', () => {
    expect(fallbackTitleForUrl('/learn/tech/system%20design')).toBe('System Design');
  });
});

describe('sanitizeTabUrl', () => {
  it('drops the interview guest token from the hash', () => {
    expect(sanitizeTabUrl('/learn/studio?item=two-sum#room=ABC123&guestToken=secret-tok')).toBe(
      '/learn/studio?item=two-sum#room=ABC123',
    );
    expect(sanitizeTabUrl('/learn/studio#guestToken=secret-tok')).toBe('/learn/studio');
  });

  it('drops the interview guest token from the query', () => {
    expect(sanitizeTabUrl('/learn/studio?item=two-sum&guestToken=secret-tok')).toBe(
      '/learn/studio?item=two-sum',
    );
    expect(sanitizeTabUrl('/learn/studio?guestToken=secret-tok')).toBe('/learn/studio');
  });

  it('leaves document hashes and ordinary queries untouched', () => {
    expect(sanitizeTabUrl('/learn/dojo#g/vim/level-3')).toBe('/learn/dojo#g/vim/level-3');
    expect(sanitizeTabUrl('/learn/studio?item=two-sum')).toBe('/learn/studio?item=two-sum');
    expect(sanitizeTabUrl('/learn')).toBe('/learn');
  });

  it('keeps the tab key stable so sanitizing never forks a second tab', () => {
    const withToken = '/learn/studio?item=two-sum#guestToken=secret-tok';
    expect(tabKeyForUrl(sanitizeTabUrl(withToken))).toBe(tabKeyForUrl(withToken));
  });

  it('remembers the page, not the dialogs and drawers open over it', () => {
    expect(
      sanitizeTabUrl('/learn/studio?item=two-sum&memroom=two-sum&plate=p2&scratch=pad-1#notes'),
    ).toBe('/learn/studio?item=two-sum#notes');
    expect(sanitizeTabUrl('/learn/memory-rooms?house=map#p/two-sum')).toBe(
      '/learn/memory-rooms#p/two-sum',
    );
  });
});

describe('currentAppUrl', () => {
  const original = globalThis.location;

  afterEach(() => {
    if (original)
      Object.defineProperty(globalThis, 'location', { value: original, configurable: true });
    else Reflect.deleteProperty(globalThis as Record<string, unknown>, 'location');
  });

  it('never hands the tab store a URL still carrying the guest token', () => {
    Object.defineProperty(globalThis, 'location', {
      value: {
        pathname: '/learn/studio',
        search: '?item=two-sum',
        hash: '#room=ABC123&guestToken=secret-tok',
      },
      configurable: true,
    });
    expect(currentAppUrl()).toBe('/learn/studio?item=two-sum#room=ABC123');
  });
});
