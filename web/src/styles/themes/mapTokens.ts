/** linear-pad design tokens for one color mode. */
export type AlgoTokens = {
  bg: string;
  surface: string;
  'surface-2': string;
  border: string;
  'border-strong': string;
  text: string;
  'text-2': string;
  'text-3': string;
  accent: string;
  'accent-bg': string;
  'accent-contrast': string;
  focus: string;
  'team0-bg': string;
  'team0-stroke': string;
  'team1-bg': string;
  'team1-stroke': string;
  'team1-text': string;
  'team2-bg': string;
  'team2-stroke': string;
  'team2-text': string;
  edge: string;
  'edge-active': string;
  'edge-clash': string;
  ring: string;
  good: string;
  'good-bg': string;
  'good-contrast': string;
  warn: string;
  'warn-bg': string;
  'warn-contrast': string;
  bad: string;
  'bad-bg': string;
  'bad-contrast': string;
  secondary: string;
  'secondary-foreground': string;
  muted: string;
  'muted-foreground': string;
  input: string;
  sidebar: string;
  'sidebar-foreground': string;
  'sidebar-primary': string;
  'sidebar-primary-foreground': string;
  'sidebar-border': string;
  radius: string;
  sans: string;
  mono: string;
  'shadow-sm': string;
  'shadow-md': string;
  'shadow-lg': string;
  'shadow-xl': string;
  'border-width': string;
};

export type ColorTokens = Pick<
  AlgoTokens,
  | 'bg'
  | 'surface'
  | 'surface-2'
  | 'border'
  | 'border-strong'
  | 'text'
  | 'text-2'
  | 'text-3'
  | 'accent'
  | 'accent-bg'
  | 'accent-contrast'
  | 'focus'
  | 'team0-bg'
  | 'team0-stroke'
  | 'team1-bg'
  | 'team1-stroke'
  | 'team1-text'
  | 'team2-bg'
  | 'team2-stroke'
  | 'team2-text'
  | 'edge'
  | 'edge-active'
  | 'edge-clash'
  | 'ring'
  | 'good'
  | 'good-bg'
  | 'good-contrast'
  | 'warn'
  | 'warn-bg'
  | 'warn-contrast'
  | 'bad'
  | 'bad-bg'
  | 'bad-contrast'
  | 'secondary'
  | 'secondary-foreground'
  | 'muted'
  | 'muted-foreground'
  | 'input'
  | 'sidebar'
  | 'sidebar-foreground'
  | 'sidebar-primary'
  | 'sidebar-primary-foreground'
  | 'sidebar-border'
>;

export type ChromeTokens = Pick<
  AlgoTokens,
  | 'radius'
  | 'sans'
  | 'mono'
  | 'shadow-sm'
  | 'shadow-md'
  | 'shadow-lg'
  | 'shadow-xl'
  | 'border-width'
>;

const COLOR_KEYS: readonly (keyof ColorTokens)[] = [
  'bg',
  'surface',
  'surface-2',
  'border',
  'border-strong',
  'text',
  'text-2',
  'text-3',
  'accent',
  'accent-bg',
  'accent-contrast',
  'focus',
  'team0-bg',
  'team0-stroke',
  'team1-bg',
  'team1-stroke',
  'team1-text',
  'team2-bg',
  'team2-stroke',
  'team2-text',
  'edge',
  'edge-active',
  'edge-clash',
  'ring',
  'good',
  'good-bg',
  'good-contrast',
  'warn',
  'warn-bg',
  'warn-contrast',
  'bad',
  'bad-bg',
  'bad-contrast',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'input',
  'sidebar',
  'sidebar-foreground',
  'sidebar-primary',
  'sidebar-primary-foreground',
  'sidebar-border',
];

const CHROME_KEYS: readonly (keyof ChromeTokens)[] = [
  'radius',
  'sans',
  'mono',
  'shadow-sm',
  'shadow-md',
  'shadow-lg',
  'shadow-xl',
  'border-width',
];

export function splitTokens(tokens: AlgoTokens): { colors: ColorTokens; chrome: ChromeTokens } {
  const colors = {} as ColorTokens;
  const chrome = {} as ChromeTokens;
  for (const k of COLOR_KEYS) colors[k] = tokens[k];
  for (const k of CHROME_KEYS) chrome[k] = tokens[k];
  return { colors, chrome };
}

export function mergeTokens(colors: ColorTokens, chrome: ChromeTokens): AlgoTokens {
  return { ...colors, ...chrome };
}

function normalizeCssTokenValue(value: string): string {
  return value.trim().replace(/,+$/, '');
}

export function tokensToCssVars(tokens: AlgoTokens): string {
  return Object.entries(tokens)
    .map(([k, v]) => `  --${k}: ${normalizeCssTokenValue(v)};`)
    .join('\n');
}
