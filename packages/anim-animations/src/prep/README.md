# Prep tier

Stable import surface for the prep animation library (`prep-*` IDs).

| Path                                                         | Role                                          |
| ------------------------------------------------------------ | --------------------------------------------- |
| [`index.ts`](./index.ts)                                     | Canonical barrel (`prepPlugins`, `PREP_DATA`) |
| [`../imported/prepManifest.ts`](../imported/prepManifest.ts) | Generated catalog rows                        |
| [`../imported/prepSimulators/`](../imported/prepSimulators/) | Hand/sim View + record implementations        |
| [`../imported/prepFactory.tsx`](../imported/prepFactory.tsx) | Plugin factory                                |

Consumers should load prep via the group loader (`GROUP_LOADERS.prep`) or this barrel — not by deep-importing individual problem files.
