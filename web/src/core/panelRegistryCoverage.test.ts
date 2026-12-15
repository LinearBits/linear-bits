import { describe, expect, it } from 'vitest';
import { panelsConfig, SIDEBAR_ONLY_PANELS } from './panelRegistry';
import { PANEL_ICONS } from '@/components/shared/nodeui/panelIconMap';
import { LEARN_PANEL_BODIES } from '@/surfaces/learning/panels/PanelBodyRouter';
import { DEFERRED_LEARN_PANEL_BODIES } from '@/surfaces/learning/panels/learnPanelBodies';
import { INTERVIEW_PANEL_BODIES } from '@/surfaces/career/interview/interviewPanelBodies';
import { hasExplicitNodeSize, hasExplicitNodeTier } from '@/core/nodeTokens';
import { hasExplicitAccent } from './panelAccent';
import { PANEL_NODE_CHROME } from './panelNodeChrome';
import { STUDIO_CHANNEL_META } from '@/shell/studioChrome';
import { STUDIO_STAGE_KINDS } from '@/surfaces/collaboration/canvas/layout/layoutAlgorithms';
import { PANEL_ALIASES, resolvePanelKind } from './panelAliases';

/**
 * Completeness guard tying the five parallel per-kind registries together so a new
 * panel kind can't be added to one map and silently forgotten in the others
 * (which is how kinds ended up spawning at the wrong size / with no icon).
 *
 * "Addable" = shown in the +-menu (panelsConfig minus sidebar-only kinds). Every
 * addable kind must resolve an icon, an explicit node size + tier, and a body —
 * either a direct PANEL_BODIES entry or one of the documented composite / plugin
 * dispatch paths below.
 */

/** Composite surfaces dispatched by PanelNodeBody, not PANEL_BODIES. */
const COMPOSITE_BODY_KINDS = new Set([
  'overview',
  'quiz',
  'build',
  'run',
  'design-board',
  'problem-card',
  'scene-card',
  'animation-card',
  'article-card',
]);
/** Lazy body paths (deferred learn pack / interview / collab) — still count as resolvable. */
const LAZY_BODY_KINDS = new Set([
  'collab-code',
  ...Object.keys(DEFERRED_LEARN_PANEL_BODIES),
  ...Object.keys(INTERVIEW_PANEL_BODIES),
]);
const PANEL_BODIES = {
  ...LEARN_PANEL_BODIES,
  ...DEFERRED_LEARN_PANEL_BODIES,
  ...INTERVIEW_PANEL_BODIES,
};

const ADDABLE = panelsConfig.map((p) => p.id).filter((id) => !SIDEBAR_ONLY_PANELS.has(id));

function hasResolvableBody(id: string): boolean {
  const resolved = resolvePanelKind(id);
  return (
    !!PANEL_BODIES[id] ||
    !!PANEL_BODIES[resolved] ||
    COMPOSITE_BODY_KINDS.has(id) ||
    COMPOSITE_BODY_KINDS.has(resolved) ||
    LAZY_BODY_KINDS.has(id) ||
    LAZY_BODY_KINDS.has(resolved)
  );
}

describe('panel-kind registry coverage', () => {
  it('every addable kind has an icon', () => {
    const missing = ADDABLE.filter((id) => !PANEL_ICONS[id]);
    expect(missing, `no PANEL_ICONS entry: ${missing.join(', ')}`).toEqual([]);
  });

  it('every addable kind has an explicit node size', () => {
    const missing = ADDABLE.filter((id) => !hasExplicitNodeSize(id));
    expect(missing, `no nodeTokens SIZE entry: ${missing.join(', ')}`).toEqual([]);
  });

  it('every addable kind has an explicit node tier', () => {
    const missing = ADDABLE.filter((id) => !hasExplicitNodeTier(id));
    expect(missing, `no nodeTokens KIND_TIER entry: ${missing.join(', ')}`).toEqual([]);
  });

  it('every addable kind resolves a body (direct, composite, or alias)', () => {
    const missing = ADDABLE.filter((id) => !hasResolvableBody(id));
    expect(missing, `no resolvable body: ${missing.join(', ')}`).toEqual([]);
  });
});

/**
 * Studio spine stage kinds render as full-width canvas stages (not rail panels),
 * so each must be registered in EVERY parallel per-kind studio map or a kind added
 * to one map silently drifts out of the others (wrong accent, blank channel label,
 * mis-classified layout). These are the pure-panel spine stages; the composite
 * surfaces (overview/quiz/assemble) are guarded via COMPOSITE_BODY_KINDS above.
 */
const STUDIO_SPINE_STAGE_KINDS = ['run', 'build'];

describe('studio stage-kind map coverage', () => {
  it('every spine stage kind has an explicit panel accent', () => {
    const missing = STUDIO_SPINE_STAGE_KINDS.filter((k) => !hasExplicitAccent(k));
    expect(missing, `no panelAccent entry: ${missing.join(', ')}`).toEqual([]);
  });

  it('every spine stage kind has panel node chrome', () => {
    const missing = STUDIO_SPINE_STAGE_KINDS.filter((k) => !(k in PANEL_NODE_CHROME));
    expect(missing, `no PANEL_NODE_CHROME entry: ${missing.join(', ')}`).toEqual([]);
  });

  it('every spine stage kind has a studio channel label', () => {
    const missing = STUDIO_SPINE_STAGE_KINDS.filter((k) => !(k in STUDIO_CHANNEL_META));
    expect(missing, `no STUDIO_CHANNEL_META entry: ${missing.join(', ')}`).toEqual([]);
  });

  it('every spine stage kind is classified as a studio stage', () => {
    const missing = STUDIO_SPINE_STAGE_KINDS.filter((k) => !STUDIO_STAGE_KINDS.has(k));
    expect(missing, `not in STUDIO_STAGE_KINDS: ${missing.join(', ')}`).toEqual([]);
  });
});

describe('consolidated alias coverage', () => {
  it('every alias resolves to a registry id with a body or composite path', () => {
    const missing = Object.keys(PANEL_ALIASES).filter((legacy) => {
      const canonical = resolvePanelKind(legacy);
      return (
        !PANEL_BODIES[canonical] &&
        !COMPOSITE_BODY_KINDS.has(canonical) &&
        !LAZY_BODY_KINDS.has(canonical)
      );
    });
    expect(missing, `alias has no body: ${missing.join(', ')}`).toEqual([]);
  });
});
