/** Legacy decoder shape retained for old plates; contains no authored data. */
export type PublishedProblemRoomMetadata = Readonly<{
  setting: Readonly<{ id: string; structure: string }>;
  techniques: Readonly<{
    pattern: string;
    beacons: readonly Readonly<{ id: string; meaning: string }>[];
    modifiers: readonly string[];
  }>;
  characters: readonly Readonly<{ id: string; roles: readonly string[] }>[];
  props: readonly Readonly<{ id: string; meaning: string }>[];
  channels: Readonly<{ difficulty: string; complexity: string; trap?: string }>;
  mnemonic: string;
  solutionCue: string;
  enrichment?: string;
}>;
