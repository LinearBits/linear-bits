/**
 * Contract for app entities on the Ideas board: one `app` card kind, one
 * adapter per entity type (lesson, article, scene…). An adapter knows how to
 * load an entity's card face lazily, where it opens in the app, how to find it
 * by text, and which in-app URLs name it. Adapters never ship entity data in
 * the board chunk: `load` and `search` dynamic-import the store they read.
 */
import type { LucideIcon } from 'lucide-react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { CatalogLockReason } from '@/content/catalogLock';

export type AppEntityType =
  | 'lesson'
  | 'course'
  | 'article'
  | 'scene'
  | 'skill'
  | 'game'
  | 'plan'
  | 'glossary'
  /** A problem's own hands-on Dojo game (its arcade instance). */
  | 'dojo';

/** What an entity's card face shows. Built from published, viewer-safe fields only. */
interface AppEntityView {
  title: string;
  /** Short kicker above the title ("Lesson · Two pointers"). */
  subtitle?: string | undefined;
  /** One paragraph, omitted when the viewer may not read the entity. */
  blurb?: string | undefined;
  /** Up to four compact facts ("12 min", "Medium", "8 lessons"). */
  facts?: readonly string[] | undefined;
  /** A small image (scene art, cover); same-origin or CDN. */
  thumb?: string | undefined;
  /** Accent for the card's spine, a CSS colour. */
  accent?: string | undefined;
}

/** The access check an adapter asks for; the card resolves it with the viewer's plan. */
export type AppEntityGate =
  | { type: 'open' }
  | { type: 'admin' }
  /** Gated like a catalog item (lessons, quizzes): the standard catalog verdict. */
  | { type: 'catalog'; itemId: string }
  /** Needs an account (sign-in) or a plan, decided by the adapter's own rule. */
  | { type: 'fixed'; reason: CatalogLockReason };

export interface AppEntityLoaded {
  view: AppEntityView;
  gate: AppEntityGate;
}

export interface AppEntityHit {
  type: AppEntityType;
  id: string;
  title: string;
  detail?: string | undefined;
}

export interface AppEntityAdapter {
  type: AppEntityType;
  /** Singular label ("Lesson") for the badge, picker and menus. */
  label: string;
  icon: LucideIcon;
  /** Default card colour. */
  color: 'sun' | 'sky' | 'mint' | 'rose' | 'lavender' | 'amber';
  /** Card face for `id`, or null when the entity no longer exists. */
  load: (id: string, runtime?: AppRuntime) => Promise<AppEntityLoaded | null>;
  /** Where the entity opens in the app (absolute path + query/hash); null when it has no page. */
  href: (id: string) => string | null;
  /**
   * Open the entity in place (a dialog over the board) instead of leaving for
   * its page. Returns false when it could not; the card then falls back to `href`.
   */
  open?: ((id: string) => boolean) | undefined;
  /** Label for the in-place open action ("Play"); defaults to "Open". */
  openLabel?: string | undefined;
  /** What a card says when `load` finds nothing (default: no longer in the app). */
  missingLine?: string | undefined;
  /**
   * For a face built from this device's own state (Dojo progress): calls
   * `onChange` whenever that state moves, and the face loads again in place.
   */
  watch?: ((onChange: () => void) => () => void) | undefined;
  /** Text search over this type; best first. */
  search: (query: string, limit: number, runtime?: AppRuntime) => Promise<AppEntityHit[]>;
  /** The entity id an in-app URL names, if it names one of this type. */
  parseUrl: (url: URL) => string | null;
}
