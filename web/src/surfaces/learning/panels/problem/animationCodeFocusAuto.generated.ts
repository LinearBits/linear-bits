/**
 * Code-focus patterns for the prep-tier problem library (~360 animations),
 * batch-authored per problem rather than hand-tuned with the DRY helpers in
 * `animationCodeFocus.ts` — one plain regex per move, generated against each
 * problem's own recorded moves and shipped source, then verified against the
 * live plugins by `animationCodeFocus.live.test.ts`. Regenerate by re-running
 * the pattern-authoring workflow rather than hand-editing entries.
 *
 * The entries live in `animationCodeFocusAuto/shardNN.generated.ts`, placed by
 * FNV-1a of the animation id modulo 16 (see `animationCodeFocus.ts`), so the replay
 * dialog loads one shard rather than every problem's patterns. This merged view
 * is for tests and tooling only.
 */
import type { MoveFocusPatterns } from './animationCodeFocus';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard00 } from './animationCodeFocusAuto/shard00.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard01 } from './animationCodeFocusAuto/shard01.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard02 } from './animationCodeFocusAuto/shard02.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard03 } from './animationCodeFocusAuto/shard03.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard04 } from './animationCodeFocusAuto/shard04.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard05 } from './animationCodeFocusAuto/shard05.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard06 } from './animationCodeFocusAuto/shard06.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard07 } from './animationCodeFocusAuto/shard07.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard08 } from './animationCodeFocusAuto/shard08.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard09 } from './animationCodeFocusAuto/shard09.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard10 } from './animationCodeFocusAuto/shard10.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard11 } from './animationCodeFocusAuto/shard11.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard12 } from './animationCodeFocusAuto/shard12.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard13 } from './animationCodeFocusAuto/shard13.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard14 } from './animationCodeFocusAuto/shard14.generated';
import { FOCUS_BY_ANIMATION_AUTO_SHARD as shard15 } from './animationCodeFocusAuto/shard15.generated';

export const FOCUS_BY_ANIMATION_AUTO: Readonly<Record<string, MoveFocusPatterns>> = Object.assign(
  {},
  shard00,
  shard01,
  shard02,
  shard03,
  shard04,
  shard05,
  shard06,
  shard07,
  shard08,
  shard09,
  shard10,
  shard11,
  shard12,
  shard13,
  shard14,
  shard15,
);
