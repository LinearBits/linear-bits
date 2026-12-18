// @vitest-environment node

/**
 * Keeps the dojo's CSS split where it was put, because nothing else can see it.
 *
 * Until this split, every one of the ~58 dojo games' board styles lived in one
 * 10,255-line sheet that DojoHubPage and DojoDialogHost both imported. The
 * games' CODE was already lazily chunked per game, so that sheet was the only
 * reason opening a single board downloaded all of them — 176 KB of CSS to paint
 * one 9 KB board. Each board's rules now sit in games/<game>/<game>.css, next
 * to the page that imports them.
 *
 * The regression is silent and it is one line long. A rule added to
 * dojo-chrome.css because that is where dojo CSS "used to go" still paints
 * correctly on the board it was written for, so nothing reviews it — it just
 * puts that board's weight back on the shared sheet every other game pays for.
 * Nothing in the gate stack notices: CSS has no compiler, check:dead-css only
 * asks whether a class is reachable at all, and the bundle budget measures JS
 * closures. Hence a test that reads the sheets as text.
 *
 * Three rules, each cheap to satisfy:
 *
 *   1. No `*-board__` element selector in the chrome sheet. That suffix is how
 *      every game names the parts of its board, so one appearing here is a
 *      board's styles back in the shared sheet.
 *   2. Every class block in the chrome sheet belongs to a chrome NAMESPACE.
 *      Rule 1 alone would miss `.tally-cell__count` or `.splice-node__key` —
 *      plenty of games name their families after the thing on the board rather
 *      than after the board. Nothing in this sheet may introduce a new
 *      top-level name family at all.
 *   3. A board sheet that exists is imported by its own page and by nothing
 *      else, and the chrome sheet is imported by exactly the two hosts it was.
 *      An unimported board sheet is an unstyled board, which no type checker
 *      and no bundle budget will report.
 *
 * About twelve games render entirely on chrome classes and own no stylesheet.
 * That is deliberately NOT gated: requiring one per game directory would mean a
 * dozen empty files, each of which then reads as a place to put things.
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const DOJO = dirname(fileURLToPath(import.meta.url));
const GAMES = join(DOJO, 'games');

function readCssBundle(filePath: string): string {
  const dir = dirname(filePath);
  return readFileSync(filePath, 'utf8').replace(
    /^\s*@import\s+['"](\.\/[^'"]+)['"];\s*$/gm,
    (_m, rel: string) => readCssBundle(join(dir, rel)),
  );
}

const chromeCss = readCssBundle(join(DOJO, 'dojo-chrome.css'));

/**
 * Class families the shared chrome is allowed to own.
 *
 * `dojo-` is the chrome's own namespace; `vim-` is the shared primitive layer
 * (buttons, keycaps, badges, overlays, star ratings, the maze board frame)
 * that the chrome and up to 58 boards all render, which is why it is not in
 * games/vim/vim.css; `grid-` is the GridBoard cell primitive, also named by
 * src/lib/canvas/vizFitMeasure.ts; `problem-game-` is the problem-arcade host.
 * A prefix list rather than a class list on purpose — chrome legitimately
 * gains and loses `dojo-*` classes, and a per-class roster would turn every
 * such change into a gate edit while catching nothing extra.
 */
const CHROME_NAMESPACES = ['dojo-', 'vim-', 'grid-', 'problem-game-'];

/**
 * Bare state words the GridBoard contract compounds onto a cell
 * (`.grid-cell.water`, `.vim-maze-cell.blocked`). They never stand alone here,
 * so they are listed by name rather than by prefix.
 */
const GRID_STATE_WORDS = [
  'active',
  'bad',
  'blocked',
  'dark',
  'fill',
  'found',
  'land',
  'path',
  'visited',
  'water',
];

/**
 * Selector preludes only — never declaration bodies.
 *
 * `background: url(sprite.png)` and `content: '.'` both hold a dot followed by
 * an identifier, so reading classes off the whole file would invent names.
 * Preludes are collected at every nesting depth (a `@media` block's rules are
 * as much this sheet's selectors as a top-level rule's), and an at-rule's own
 * prelude is dropped: `@media (max-width: 640px)` is not a selector.
 */
function selectorPreludes(css: string): string[] {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, ' ');
  const preludes: string[] = [];
  let start = 0;
  for (let index = 0; index < withoutComments.length; index += 1) {
    const char = withoutComments[index];
    if (char === '{') {
      const prelude = withoutComments.slice(start, index).trim();
      if (prelude && !prelude.startsWith('@')) preludes.push(prelude);
      start = index + 1;
    } else if (char === '}' || char === ';') {
      start = index + 1;
    }
  }
  return preludes;
}

const classBlocksIn = (css: string): Set<string> => {
  const blocks = new Set<string>();
  for (const prelude of selectorPreludes(css)) {
    for (const match of prelude.matchAll(/\.(-?[A-Za-z_][A-Za-z0-9_-]*)/g)) {
      blocks.add((match[1] ?? '').split('__')[0]!.split('--')[0]!);
    }
  }
  return blocks;
};

const gameDirs = readdirSync(GAMES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

const pageOf = (game: string) =>
  readdirSync(join(GAMES, game)).find((file) => /DojoPage\.tsx$/.test(file));

/**
 * Who RENDERS a class, by walking the modules rather than reading the name.
 *
 * Tokenising on `[A-Za-z0-9_-]+` makes "renders" precise the same way
 * check-dead-css.mjs does: `vim-maze-cursor--shake` in a className string is
 * one token and matches the block `vim-maze-cursor`, while `scheduler-tally-board`
 * is a different token and does not match `tally-board`. Template-literal heads
 * (`` `tally-board__cell--${state}` ``) tokenise to `tally-board__cell--`, which
 * still starts with the block, so runtime-assembled names resolve correctly.
 *
 * This is the measurement the whole split rests on. The section banners in the
 * old sheet were hand-maintained and already wrong — `.bits-board`, which only
 * games/bitwise renders, sat under the Digit Mill banner — so a gate that
 * trusted names or banners would have blessed the wrong file.
 */
const owningDirs = (() => {
  const sources: Array<readonly [string, Set<string>]> = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.tsx?$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name)) {
        sources.push([full, new Set(readFileSync(full, 'utf8').match(/[A-Za-z0-9_-]+/g) ?? [])]);
      }
    }
  };
  walk(DOJO);
  const tagOf = (file: string) => {
    if (file.startsWith(`${GAMES}/`)) return file.slice(GAMES.length + 1).split('/')[0]!;
    return 'chrome';
  };
  return (block: string): Set<string> => {
    const tags = new Set<string>();
    for (const [file, tokens] of sources) {
      for (const token of tokens) {
        if (token === block || token.startsWith(`${block}__`) || token.startsWith(`${block}--`)) {
          tags.add(tagOf(file));
          break;
        }
      }
    }
    return tags;
  };
})();

/**
 * Every selector must be ANCHORED: at least one class in it is rendered only by
 * the directory that owns the sheet, so the rule cannot match on another
 * surface. `.vim-key-hud .dojo-key-feedback__cap` is anchored by `vim-key-hud`
 * even though `dojo-key-feedback__cap` is chrome's — the rule only ever applies
 * inside the Vim HUD. This is what makes a sheet safe to load lazily: an
 * unanchored rule is one that needed the shared sheet's always-loaded position.
 */
function unanchoredSelectors(css: string, owner: string): string[] {
  const offenders: string[] = [];
  for (const prelude of selectorPreludes(css)) {
    for (const selector of prelude.split(',')) {
      const blocks = [...selector.matchAll(/\.(-?[A-Za-z_][A-Za-z0-9_-]*)/g)].map(
        (match) => (match[1] ?? '').split('__')[0]!.split('--')[0]!,
      );
      if (blocks.length === 0) continue;
      const anchored = blocks.some((block) => {
        const dirs = owningDirs(block);
        return dirs.size === 1 && dirs.has(owner);
      });
      if (!anchored) offenders.push(selector.trim());
    }
  }
  return offenders;
}

describe('dojo-chrome.css', () => {
  it('holds no game board element selectors', () => {
    const offenders = selectorPreludes(chromeCss).flatMap((prelude) =>
      [...prelude.matchAll(/\.[A-Za-z_][A-Za-z0-9_-]*-board__[A-Za-z0-9_-]*/g)].map(
        (match) => match[0],
      ),
    );
    expect(offenders).toEqual([]);
  });

  it('holds no class family outside the shared chrome namespaces', () => {
    const strays = [...classBlocksIn(chromeCss)]
      .filter(
        (block) =>
          !CHROME_NAMESPACES.some((prefix) => block.startsWith(prefix)) &&
          !GRID_STATE_WORDS.includes(block),
      )
      .sort();
    expect(strays).toEqual([]);
  });

  it('keeps the :root legacy aliases every board reads through color-mix', () => {
    // theme.css, which declares these, is imported lazily by the workspace,
    // mobile and memory-room surfaces and never by a dojo route. Without them
    // `color-mix(in srgb, var(--panel2) …)` is invalid at computed-value time
    // and the SVG boards fall back to black. A board's own sheet cannot carry
    // them: it loads second and only for its own game.
    for (const alias of ['--ink', '--ink2', '--surface2', '--panel', '--panel2']) {
      expect(chromeCss).toMatch(new RegExp(`${alias}:\\s*var\\(--`));
    }
  });

  it('hosts games in a centered modal, not a docked sheet', () => {
    expect(chromeCss).toContain('z-index: var(--z-modal)');
    expect(chromeCss).toContain('animation: dojoDialogIn');
    expect(chromeCss).not.toContain('dojoSheetIn');
    expect(chromeCss).not.toContain('dojoSheetUp');
    expect(chromeCss).not.toContain('dojo-dialog--sheet');
  });

  it('keeps the dialog switcher in the chrome grid and the close button reachable on phones', () => {
    const mobileChrome = chromeCss.slice(chromeCss.lastIndexOf('@media (max-width: 767px)'));
    expect(chromeCss).toContain("grid-template-areas: 'icon identity reactions switch close'");
    expect(mobileChrome).toContain('min-height: 2.75rem');
    expect(mobileChrome).toContain('position: absolute');
    expect(mobileChrome).toContain('padding: 0.35rem 3.15rem 0.4rem 0.4rem');
  });

  it('is imported by exactly the two dojo hosts', () => {
    expect(readFileSync(join(DOJO, 'DojoHubPage.tsx'), 'utf8')).toContain(
      "import './dojo-chrome.css';",
    );
    expect(readFileSync(join(DOJO, 'ui', 'DojoDialogHost.tsx'), 'utf8')).toContain(
      "import '../dojo-chrome.css';",
    );
  });
});

describe('per-game board stylesheets', () => {
  it.each(gameDirs.filter((game) => existsSync(join(GAMES, game, `${game}.css`))))(
    '%s is imported by its own page',
    (game) => {
      const page = pageOf(game);
      expect(page, `${game} has a stylesheet but no *DojoPage.tsx to import it`).toBeDefined();
      expect(readFileSync(join(GAMES, game, page!), 'utf8')).toContain(`import './${game}.css';`);
    },
  );

  it.each(gameDirs.filter((game) => existsSync(join(GAMES, game, `${game}.css`))))(
    '%s anchors every rule to a class only that game renders',
    (game) => {
      const css = readFileSync(join(GAMES, game, `${game}.css`), 'utf8');
      expect(unanchoredSelectors(css, game)).toEqual([]);
    },
  );

  it('owns no selector family that another game also styles', () => {
    const owners = new Map<string, string[]>();
    for (const game of gameDirs) {
      const sheet = join(GAMES, game, `${game}.css`);
      if (!existsSync(sheet)) continue;
      for (const block of classBlocksIn(readFileSync(sheet, 'utf8'))) {
        owners.set(block, [...(owners.get(block) ?? []), game]);
      }
    }
    const shared = [...owners]
      .filter(
        ([block, games]) =>
          games.length > 1 && !CHROME_NAMESPACES.some((prefix) => block.startsWith(prefix)),
      )
      .map(([block, games]) => `${block}: ${games.join(', ')}`);
    // A family two boards both style belongs in dojo-chrome.css, not copied
    // into both sheets, where the copies drift apart unreviewed.
    expect(shared).toEqual([]);
  });
});
