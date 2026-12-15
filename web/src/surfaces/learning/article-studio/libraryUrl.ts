import { cleanLibraryView, type LibraryView } from './catalog';

/**
 * The topic facet's query key. Not `category`: the studio share URL owns that
 * name (`?track=…&category=…`), so it was stripped as a share key on page hops.
 */
const TOPIC_PARAM = 'topic';

/** Each view key and the query parameter it is written to, in URL order. */
const VIEW_PARAMS: ReadonlyArray<readonly [keyof LibraryView, string]> = [
  ['category', TOPIC_PARAM],
  ['seriesId', 'series'],
  ['tag', 'tag'],
  ['query', 'q'],
  ['sort', 'sort'],
];

/** The library view a query string asks for; a link from before `topic` still names it `category`. */
export function libraryViewFromSearch(search: string): LibraryView {
  const params = new URLSearchParams(search);
  return cleanLibraryView({
    category: params.get(TOPIC_PARAM) ?? params.get('category'),
    seriesId: params.get('series'),
    tag: params.get('tag'),
    query: params.get('q'),
    sort: params.get('sort'),
  });
}

/** Writes the view's filters into `url`'s query, leaving every other parameter as it was. */
export function writeLibraryView(url: URL, view: LibraryView): void {
  for (const [key, param] of VIEW_PARAMS) {
    url.searchParams.delete(param);
    const value = view[key];
    if (value) url.searchParams.set(param, value);
  }
}
