// Test-only readers for a Worker's wrangler.toml. Kept out of the per-Worker
// directories so every `worker.test.mjs` asserts the same parse: a second copy
// drifts silently, and a route reader that stops seeing one bracket style
// reports an empty domain list instead of failing.

/**
 * Every route record in a wrangler.toml, as raw text, in file order.
 *
 * wrangler spells routes two equivalent ways: an inline
 * `routes = [ { pattern = … } ]` array and a `[[routes]]` table array. Both
 * register the same hostname, so the split has to admit either form — and it
 * lives here once, because a reader that quietly stops recognising one bracket
 * style returns an empty list, which reads as "nothing declared" rather than as
 * a failure.
 *
 * @param {string} config Raw wrangler.toml text.
 * @returns {string[]} Text of each candidate record, comments stripped.
 */
function routeRecords(config) {
  return config.replace(/^\s*#.*$/gm, '').split(/\[\[routes\]\]|[{}]/);
}

/**
 * Custom-domain hostnames declared in a wrangler.toml, in file order.
 *
 * @param {string} config Raw wrangler.toml text.
 * @returns {string[]} Every `pattern` whose record also sets `custom_domain = true`.
 */
export function customDomains(config) {
  const domains = [];
  for (const record of routeRecords(config)) {
    const pattern = /(?:^|[\s,])pattern\s*=\s*"([^"]+)"/.exec(record);
    if (pattern && /(?:^|[\s,])custom_domain\s*=\s*true(?:$|[\s,])/.test(record)) {
      domains.push(pattern[1]);
    }
  }
  return domains;
}

/**
 * Route patterns wrangler takes as bare strings rather than tables: a single
 * `route = "host/*"` and the string elements of `routes = ["host/*", …]`.
 *
 * @param {string} config Raw wrangler.toml text.
 * @returns {string[]}
 */
function bareRoutePatterns(config) {
  const text = config.replace(/^\s*#.*$/gm, '');
  const patterns = [];
  for (const match of text.matchAll(/^\s*route\s*=\s*"([^"]+)"/gm)) patterns.push(match[1]);
  for (const match of text.matchAll(/^\s*routes\s*=\s*\[([^\]]*)\]/gm)) {
    const strings = match[1].replace(/\{[^}]*\}/g, '');
    for (const element of strings.matchAll(/"([^"]+)"/g)) patterns.push(element[1]);
  }
  return patterns;
}

/**
 * Hostnames claimed by a wrangler.toml, custom domain or zone route alike.
 *
 * A route pattern is a hostname optionally followed by a path
 * (`api.linearbits.com/*`), and it is the hostname alone that decides which
 * Worker Cloudflare hands a request to. Reading the hostname out is what lets a
 * gate notice two Workers claiming one hostname — the two then differ only in
 * deploy order, which is not a thing a repository can see.
 *
 * Every spelling counts. Reading only `pattern = …` records left a Worker that
 * declared `route = "linearbits.com/*"` looking parked: the collision gate and
 * the parked Workers' "claims no hostname" tests both saw an empty list.
 *
 * @param {string} config Raw wrangler.toml text.
 * @returns {string[]} Lower-cased hostname of every declared route: table
 *   records in file order, then bare route strings in file order.
 */
export function routeHostnames(config) {
  const patterns = [];
  for (const record of routeRecords(config)) {
    const pattern = /(?:^|[\s,])pattern\s*=\s*"([^"]+)"/.exec(record);
    if (pattern) patterns.push(pattern[1]);
  }
  patterns.push(...bareRoutePatterns(config));
  return patterns.map((pattern) => pattern.split('/')[0].toLowerCase());
}

export function stringVars(config) {
  const section = config.split(/^\[vars\][ \t]*$/m)[1]?.split(/^\[/m)[0] ?? '';
  return Object.fromEntries(
    Array.from(section.matchAll(/^(\w+)[ \t]*=[ \t]*"([^"]*)"[ \t]*$/gm), ([, key, value]) => [key, value]),
  );
}
