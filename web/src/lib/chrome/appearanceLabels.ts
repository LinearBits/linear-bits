/**
 * Names for the appearance controls that more than one surface renders.
 *
 * The color-blind palette toggle ships in the account menu, the command
 * palette, the canvas HUD, the canvas settings dialog, and the interview console
 * sheet. As five literals it had already drifted into two different names ("…
 * palette" and "… mode") and two different spellings, so the same switch read as
 * two features. One constant here is the only way that stays fixed.
 */

/** Canonical name of the color-blind palette toggle. en_US spelling — see SITE_LOCALE. */
export const COLOR_BLIND_PALETTE_LABEL = 'Color-blind palette';

/** Canonical name of the contrast toggle. */
export const MORE_CONTRAST_LABEL = 'More contrast';

/** Command-palette entry, which names the action it performs. */
export function moreContrastActionLabel(enabled: boolean): string {
  return `${enabled ? 'Disable' : 'Enable'} ${MORE_CONTRAST_LABEL.toLowerCase()}`;
}

const STATE_TITLES = {
  true: `${COLOR_BLIND_PALETTE_LABEL}: on`,
  false: `${COLOR_BLIND_PALETTE_LABEL}: off`,
} as const;

const ACTION_LABELS = {
  true: `Disable ${COLOR_BLIND_PALETTE_LABEL.toLowerCase()}`,
  false: `Enable ${COLOR_BLIND_PALETTE_LABEL.toLowerCase()}`,
} as const;

/** Tooltip for the icon-button form, which shows state rather than the action. */
export function colorBlindPaletteStateTitle(enabled: boolean): string {
  return STATE_TITLES[enabled ? 'true' : 'false'];
}

/** Accessible name / command-palette entry, which names the action the click performs. */
export function colorBlindPaletteActionLabel(enabled: boolean): string {
  return ACTION_LABELS[enabled ? 'true' : 'false'];
}
