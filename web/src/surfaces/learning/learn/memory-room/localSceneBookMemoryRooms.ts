import { sceneBookMemoryRoomVariantFor } from '@/content/memoryRooms/sceneBookMemoryRoomVariants';
import type { MemoryRoomSceneSpec } from './decoder/types';

export function withSceneBookMemoryRoom(
  scene: MemoryRoomSceneSpec,
  itemId: string,
  roomId?: string,
): MemoryRoomSceneSpec {
  const variant = roomId ? sceneBookMemoryRoomVariantFor([itemId], roomId) : null;
  if (!variant) return scene;

  const { causal_inference: inference } = variant;
  const sourceY = variant.input ? 76 : 40;
  const plateReviewed =
    variant.publication_state === 'published' &&
    Boolean(variant.sourceAnchor && variant.ruleAnchor);
  const placement = plateReviewed ? 'measured' : 'derived';
  return {
    ...scene,
    grammar: 'v3.1',
    cueCodeLanguage: variant.codeLanguage ?? 'java',
    verification: 'authored',
    status: plateReviewed ? 'verified' : 'needs-review',
    plateAlignment: plateReviewed ? 'aligned' : 'unknown',
    temporal_mode: variant.temporal_mode,
    style_mode: variant.style_mode,
    causal_inference: inference,
    visible_motion: variant.visible_motion,
    sensory_tells: variant.sensory_tells,
    event_effects: variant.event_effects,
    turn: inference.invariant_rule,
    characters: [
      {
        id: variant.performer,
        role: 'anchor',
        mode: variant.method,
        action: variant.visible_motion,
      },
    ],
    facts: [
      { id: 'input', slot: 'data', label: 'Given', value: variant.source },
      { id: 'action', slot: 'anchor', label: 'Action', value: variant.visible_motion },
      { id: 'paradox', slot: 'oddity', label: 'Notice', value: inference.visual_paradox },
      {
        id: 'rule',
        slot: 'turn',
        label: 'Rule',
        value: inference.invariant_rule,
        detail: inference.constraint_question,
        code: inference.code_mapping,
      },
      {
        id: 'cost',
        slot: 'climb',
        label: 'Cost',
        value: `${variant.time} time · ${variant.space} space`,
        detail: variant.friction_model,
      },
    ],
    hotspots: [
      {
        id: 'source',
        label: 'Given',
        x: variant.sourceAnchor?.[0] ?? 50,
        y: variant.sourceAnchor?.[1] ?? sourceY,
        detail: variant.source,
        factId: 'input',
        placement,
      },
      {
        id: 'performer',
        label: 'Action',
        x: variant.anchor[0],
        y: variant.anchor[1],
        detail: variant.visible_motion,
        characterId: variant.performer,
        factId: 'action',
        placement,
      },
      {
        id: 'rule',
        label: 'Rule',
        x: variant.ruleAnchor?.[0] ?? 82,
        y: variant.ruleAnchor?.[1] ?? 25,
        detail: inference.invariant_rule,
        code: inference.code_mapping,
        factId: 'rule',
        placement,
      },
    ],
    probe: {
      room: `${variant.palace_wing}: ${variant.room}`,
      who: variant.performer,
      impossible: inference.visual_paradox,
      means: `${inference.invariant_rule} ${inference.counterfactual.consequence}`,
      identity: `${scene.title} — ${variant.title}; ${variant.room}`,
    },
  };
}
