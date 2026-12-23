import { type ReactNode } from 'react';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
import { AdminDetailSection, type AdminDetailField } from '@admin/shell/detail/AdminDetailHost';
import { AdminDisclosure } from '@admin/shell/InfoPopover';
import { formatMoney } from '@admin/lib/format';

const JSON_PRE_CLS = 'max-h-72 overflow-auto p-2 text-[10px] leading-4';

export function money(cents: number | undefined, currency: string | undefined): string {
  return formatMoney(cents ?? 0, { currency: currency || 'USD', style: 'code' });
}

export function recordJson(record: unknown): string {
  try {
    return JSON.stringify(record, null, 2);
  } catch {
    return String(record);
  }
}

function isPrimitive(value: unknown): value is string | number | boolean | null | undefined {
  return value === null || value === undefined || typeof value !== 'object';
}

function primitiveText(value: string | number | boolean | null | undefined): ReactNode {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value === null || value === undefined || value === '') return null;
  return typeof value === 'number' ? value.toLocaleString() : value;
}

/**
 * A catalog row as the details sidebar shows it: every scalar column as a
 * label/value pair (lists of scalars joined), nested values one click away,
 * and the whole record as JSON behind a disclosure — the editor beside the
 * list shows the fields it edits, this shows everything the API sent.
 */
export function CatalogRecordBody({ record }: { record: object }) {
  const fields: AdminDetailField[] = [];
  const nested: [string, unknown][] = [];
  for (const [key, value] of Object.entries(record)) {
    if (isPrimitive(value)) {
      fields.push({ label: <span className="font-mono">{key}</span>, value: primitiveText(value) });
    } else if (Array.isArray(value) && value.every(isPrimitive)) {
      fields.push({
        label: <span className="font-mono">{key}</span>,
        value: value.length ? value.map((item) => String(item ?? '')).join(', ') : null,
        wide: value.length > 3,
      });
    } else {
      nested.push([key, value]);
    }
  }
  return (
    <>
      <AdminDetailSection title="Record" fields={fields} />
      {nested.length > 0 ? (
        <AdminDetailSection title="Nested values">
          <div className="space-y-1">
            {nested.map(([key, value]) => (
              <AdminDisclosure key={key} summary={<span className="font-mono">{key}</span>}>
                <CodeBlock
                  code={recordJson(value)}
                  language="json"
                  preClassName="max-h-48 overflow-auto p-2 text-[10px] leading-4"
                />
              </AdminDisclosure>
            ))}
          </div>
        </AdminDetailSection>
      ) : null}
      <AdminDisclosure summary="Raw record (JSON)">
        <CodeBlock code={recordJson(record)} language="json" preClassName={JSON_PRE_CLS} />
      </AdminDisclosure>
    </>
  );
}
