#!/usr/bin/env node
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runStylesCharterGate } from '@linearbits/arch-tools/styles-charter';
import * as layersConfig from '../lib/layers.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = join(ROOT, 'src');
const STYLES = join(SRC, 'styles');

const GLOBAL_STYLESHEETS = {
  'app-utilities.css':
    'Tailwind utility layer for the whole app; main.tsx loads it on the boot path.',
  'landing-chrome.css':
    'Landing-critical chrome extracted from theme.css to keep boot CSS lean; loaded by main.tsx.',
  'course-canvas.css':
    'React Flow canvas styles for every problem and canvas surface, reached through ensureCanvasFlowCssLoaded in ensureWorkspaceCss.ts, which lives here.',
  'learn-dashboard-critical.css':
    'Critical first-paint CSS for /learn; main.tsx waits on it before React mounts that route.',
  'theme.css':
    'Shared shell chrome (studio, canvas, panels, nodes), reached only through ensureThemeCss.ts, which lives here.',
  'tokens.css':
    'The token layer itself — every surface reads its variables. Split out of theme.css, which @imports it, so its only importer is inside src/styles.',
  'theme-cb-layer.css': 'Colour-blind token overrides for the theme layer; loaded by main.tsx.',
  'learn-studio.css':
    'Workspace hub chrome. vite.config.ts pins the literal path /src/styles/learnStudioCss.ts to build the cold-boot preload group, so the sheet cannot move without moving that contract.',
  'typealong.css':
    'Split out of learn-studio.css and reached only through ensureWorkspaceCss.ts, which lives here; it shares that sheet preload contract.',
  'assemble-games.css':
    'Co-loaded with @linearbits/code-puzzle/reassemble-puzzle.css by ensureWorkspaceCss.ts. Relocating it into shell/ would make src/styles import into a governed layer, which rule 2 forbids.',
  'tailwind-preflight-compat.css':
    'Tailwind v3 preflight defaults kept under v4; imported after preflight by index.css and the Chrome extension sheet.',
  'tailwind-theme.css':
    'Tailwind v4 @theme token mappings imported by index.css and app-utilities.css so semantic color and spacing utilities resolve everywhere.',
  'archival-diorama.css':
    'Shared Warm Archival Diorama tokens (--serif, --ease-diorama, --diorama-*) and shadowbox/grain helpers used across My Learning dashboard and the mounted linear-memory-language sibling suite; loaded by main.tsx.',
};

const LAYER_IMPORT_BASELINE = {};

runStylesCharterGate({
  rootDir: ROOT,
  srcDir: SRC,
  stylesDir: STYLES,
  layersConfig,
  globalStylesheets: GLOBAL_STYLESHEETS,
  layerImportBaseline: LAYER_IMPORT_BASELINE,
});
