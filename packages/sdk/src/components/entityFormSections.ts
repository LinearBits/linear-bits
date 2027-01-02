import type { DialogStepTabItem } from '@linearbits/design/ui/DialogStudioTabs';
import type { EntityField } from '../module';
import { rowsSpec } from './entityRows';

export interface SdkFormSection {
  readonly id: string;
  readonly label: string;
  readonly fields: readonly EntityField[];
}

export function isSdkFieldFilled(field: EntityField, value: string | boolean | undefined): boolean {
  if (field.type === 'boolean') return Boolean(value);
  const str = typeof value === 'string' ? value.trim() : value ? '1' : '';
  return Boolean(str) && !(Boolean(rowsSpec(field)) && str === '[]');
}

export function buildSdkFormSections(
  editableFields: readonly EntityField[],
): readonly SdkFormSection[] {
  if (editableFields.length < 6) return [];
  const rowFields = editableFields.filter((field) => Boolean(rowsSpec(field)));
  const nonRows = editableFields.filter((field) => !rowsSpec(field));
  const requiredCore = nonRows.filter((field) => field.required);
  const optionalRest = nonRows.filter((field) => !field.required);

  const sections: SdkFormSection[] = [];
  if (requiredCore.length > 0) {
    if (optionalRest.length === 1 && rowFields.length === 0) return [];
    sections.push({
      id: 'details',
      label: 'Details',
      fields: optionalRest.length === 1 ? [...requiredCore, ...optionalRest] : requiredCore,
    });
    if (rowFields.length > 0) {
      sections.push({
        id: 'items',
        label: rowFields.length === 1 ? rowFields[0]!.label : 'Items',
        fields: rowFields,
      });
    }
    if (optionalRest.length >= 2) {
      sections.push({ id: 'options', label: 'Options', fields: optionalRest });
    }
  } else if (rowFields.length > 0 && nonRows.length > 0) {
    sections.push({ id: 'details', label: 'Details', fields: nonRows });
    sections.push({
      id: 'items',
      label: rowFields.length === 1 ? rowFields[0]!.label : 'Items',
      fields: rowFields,
    });
  } else {
    const splitAt = Math.ceil(nonRows.length / 2);
    sections.push({ id: 'details', label: 'Details', fields: nonRows.slice(0, splitAt) });
    sections.push({ id: 'more', label: 'More details', fields: nonRows.slice(splitAt) });
  }
  return sections.length >= 2 ? sections : [];
}

export function summarizeSdkFormSections(
  sections: readonly SdkFormSection[],
  draft: Readonly<Record<string, string | boolean>>,
  errors: Readonly<Record<string, string>>,
): readonly DialogStepTabItem<string>[] {
  return sections.map((section) => {
    const errCount = section.fields.filter((f) => Boolean(errors[f.key])).length;
    const req = section.fields.filter((f) => f.required && f.type !== 'boolean');
    const reqDone = req.filter((f) => isSdkFieldFilled(f, draft[f.key])).length;
    const filledCount = section.fields.filter((f) => isSdkFieldFilled(f, draft[f.key])).length;
    const status =
      errCount > 0
        ? ('error' as const)
        : req.length > 0
          ? reqDone >= req.length
            ? ('complete' as const)
            : ('pending' as const)
          : filledCount > 0
            ? ('complete' as const)
            : ('optional' as const);
    const description =
      errCount > 0
        ? `${errCount} ${errCount === 1 ? 'error' : 'errors'}`
        : req.length > 0
          ? reqDone >= req.length
            ? `${req.length} required ready`
            : `${req.length - reqDone} required`
          : filledCount > 0
            ? `${filledCount} of ${section.fields.length} set`
            : 'Optional';
    return {
      id: section.id,
      label: section.label,
      description,
      status,
    };
  });
}
