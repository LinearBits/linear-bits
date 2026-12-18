/** Fallback when sibling `linear-memory-language` checkout is absent. */
export const BIG_O_CITY_WORLD_CARD = {
  id: 'big-o-city',
  kind: '3d' as const,
  name: 'Big O City',
  eyebrow: '3D City',
  tagline: 'Explore Memory Language districts in 3D.',
  roomCount: 12,
} as const;

export interface CityWorldStageProps {
  readonly chamberId?: string | undefined;
  readonly onSelectChamber?: ((chamberId: string) => void) | undefined;
  readonly onExit?: (() => void) | undefined;
  readonly showStageHeader?: boolean | undefined;
}

export function CityWorldStage(_props: CityWorldStageProps) {
  return null;
}
