import { ROUTE_DEFS } from '@/lib/navigation/routeDefs';

/**
 * The landing's primary call to action, in one place.
 *
 * index.html paints a copy of this button inside the boot shell so a paid ad
 * click sees something to press before the bundle arrives. The two must agree
 * word for word, or the CTA appears to change under the cursor at hydration;
 * LandingMetadata.test.ts pins the mirror. The button promises a room, so its
 * destination is the free room: Two Sum with the welcome dock (`/start#room`
 * forwards there too, which is why the boot shell's plain anchor still uses it).
 */
export const PRIMARY_CTA = 'Try a free room';

/**
 * The upgrade comparison link, in one place.
 *
 * Toolkit, About, and pricing use the same label for the public and Pro plans.
 */
export const COMPARE_CTA = 'Compare Free and Pro';

/**
 * Chrome name for the legacy `/store` alias, which opens the pricing page.
 */
export const STORE_LABEL = ROUTE_DEFS.store.label;
