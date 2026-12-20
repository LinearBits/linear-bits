#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBootImportsGate } from '@linearbits/arch-tools/boot-imports';

const here = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(here, '../..');
const sharedRoot = existsSync(resolve(here, '../../../packages/shared/src'))
  ? resolve(here, '../../../packages/shared/src')
  : resolve(here, '../../../node_modules/@linearbits/shared/dist');

const FORBIDDEN = [
  { re: /^@linearbits\/shared$/, label: '@linearbits/shared barrel (use a focused subpath)' },
  {
    re: /^@linearbits\/shared\/billing$/,
    label: '@linearbits/shared/billing barrel (use a focused module)',
  },
  {
    re: /^@linearbits\/shared\/ui$/,
    label: '@linearbits/shared/ui barrel (its popover and hint components ride along)',
  },
  {
    re: /^@\/platform$/,
    label: '@/platform barrel (use a focused @/platform/api/* module on the boot path)',
  },
  {
    re: /[/\\]src[/\\]platform[/\\]index\.ts$/,
    label: 'src/platform barrel (import the leaf @/platform/api/* module)',
  },
  {
    re: /^@\/lib\/seo$/,
    label: '@/lib/seo barrel (use a focused @/lib/seo/* module on the boot path)',
  },
  {
    re: /[/\\]src[/\\]lib[/\\]seo[/\\]index\.ts$/,
    label: 'src/lib/seo barrel (import the leaf @/lib/seo/* module)',
  },
  {
    re: /(?:packages[/\\]shared[/\\]src|linear-shared[/\\]src|@linearbits[/\\]shared[/\\]dist)[/\\]ui[/\\]index\.(?:ts|js)$/,
    label: 'packages/shared/src/ui barrel (import the leaf module)',
  },
  {
    re: /(?:packages[/\\]shared[/\\]src|linear-shared[/\\]src|@linearbits[/\\]shared[/\\]dist)[/\\]billing[/\\]index\.(?:ts|js)$/,
    label: 'packages/shared/src/billing barrel (import the leaf module)',
  },
  { re: /[/\\]core[/\\]registry\.ts$/, label: 'core/registry (animations)' },
  { re: /[/\\]core[/\\]index\.ts$/, label: 'core barrel (re-exports registry)' },
  { re: /@linear-anim\/animations/, label: '@linear-anim/animations' },
  { re: /^@linear-anim\/runtime$/, label: '@linear-anim/runtime barrel' },
  { re: /[/\\]styles[/\\]themes[/\\]sources([/\\.]|$)/, label: 'themeSources' },
  { re: /[/\\]styles[/\\]theme\.css$/, label: 'theme.css (defer via ensureThemeCss)' },
  {
    re: /[/\\]styles[/\\]themes[/\\]index\.css$/,
    label: 'themes/index.css (defer via ensureThemeCss)',
  },
  { re: /[/\\]ProductSyncHooks\.tsx$/, label: 'ProductSyncHooks (must stay lazy)' },
  { re: /^@stripe\//, label: '@stripe/* (EmbeddedCheckoutDialog must stay lazy)' },
  { re: /^@dnd-kit\//, label: '@dnd-kit/* (AppTabStrip must stay lazy)' },
  {
    re: /[/\\]plugins[/\\]_generated[/\\]pluginMeta\.ts$/,
    label: 'plugins/_generated/pluginMeta (boot must use pluginMetaSummary)',
  },
  {
    re: /[/\\](?:builtInCourseSources|installedPacks|installedPackContent)\.ts$/,
    label: 'course and extension runtime (boot must use the generated catalog metadata)',
  },
];

runBootImportsGate({
  rootDir,
  srcDir: resolve(rootDir, 'src'),
  sharedPackage: '@linearbits/shared',
  sharedRoot,
  forbidden: FORBIDDEN,
});
