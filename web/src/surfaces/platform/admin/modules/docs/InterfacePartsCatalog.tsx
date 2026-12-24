import { DocSection } from './docsPrimitives';
import { BUTTON_PARTS } from './InterfacePartsButtons';
import { DATA_PARTS, DIALOG_PARTS } from './InterfacePartsData';
import { FEEDBACK_PARTS } from './InterfacePartsFeedback';
import { INPUT_PARTS } from './InterfacePartsInputs';
import { Part, type PartGroup } from './InterfacePartsKit';
import { LIST_PARTS } from './InterfacePartsLists';
import { NUMBER_PARTS } from './InterfacePartsNumbers';
import { NAVIGATION_PARTS, SHELL_PARTS } from './InterfacePartsShells';

/** `InterfaceParts.test.tsx` fails when a file in `packages/design/src/ui` has no entry here. */
export const PART_GROUPS: readonly PartGroup[] = [
  BUTTON_PARTS,
  INPUT_PARTS,
  LIST_PARTS,
  FEEDBACK_PARTS,
  NUMBER_PARTS,
  DIALOG_PARTS,
  SHELL_PARTS,
  NAVIGATION_PARTS,
  DATA_PARTS,
];

export function InterfacePartsCatalog() {
  const total = PART_GROUPS.reduce((sum, group) => sum + group.parts.length, 0);
  return (
    <>
      <p className="mb-0 mt-10 text-[12px] text-ink3">{total} more parts, grouped by job</p>
      {PART_GROUPS.map((group) => (
        <DocSection key={group.title} title={group.title}>
          <ul className="m-0 list-none p-0">
            {group.parts.map((part) => (
              <Part key={part.name} name={part.name} rule={part.rule}>
                {part.example}
              </Part>
            ))}
          </ul>
        </DocSection>
      ))}
    </>
  );
}
