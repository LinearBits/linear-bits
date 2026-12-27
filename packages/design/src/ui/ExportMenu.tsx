/**
 * Copies a result set as Markdown, JSON, or CSV, or downloads it as a CSV file.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/DownloadResultsButton.tsx`
 * (Apache-2.0).
 */
import { useEffect, useRef, useState } from 'react';
import { CheckIcon, ChevronDownIcon, CopyIcon, DownloadIcon } from 'lucide-react';
import { announce } from './announce';
import { copyToClipboard } from './copyToClipboard';
import { Button, type ButtonProps } from './formControls';
import { PopoverMenuPanel, popoverMenuItemClass, usePopoverMenu } from './popoverMenu';

export type ExportRow = Readonly<Record<string, string | number | boolean | null | undefined>>;

/** One CSV field: a leading formula character opens as text, separators and quotes are quoted. */
export function toCsvCell(value: ExportRow[string]): string {
  const text = value == null ? '' : String(value);
  const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Every column any row has: a value missing from the first row is still a column. */
function columnsOf(rows: readonly ExportRow[]): string[] {
  return [...new Set(rows.flatMap((row) => Object.keys(row)))];
}

export function rowsToCsv(rows: readonly ExportRow[]): string {
  const columns = columnsOf(rows);
  return [columns.map(toCsvCell), ...rows.map((row) => columns.map((key) => toCsvCell(row[key])))]
    .map((cells) => cells.join(','))
    .join('\n');
}

export function rowsToMarkdown(rows: readonly ExportRow[]): string {
  const columns = columnsOf(rows);
  const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`;
  const cell = (value: ExportRow[string]) =>
    (value == null ? '' : String(value))
      .replace(/\\/g, '\\\\')
      .replace(/\|/g, '\\|')
      .replace(/\r?\n/g, ' ');
  return [
    line(columns.map(cell)),
    line(columns.map(() => '---')),
    ...rows.map((row) => line(columns.map((key) => cell(row[key])))),
  ].join('\n');
}

function downloadCsv(rows: readonly ExportRow[], fileName: string) {
  // Excel reads a CSV as UTF-8 only when it starts with a byte order mark.
  const url = URL.createObjectURL(
    new Blob(['\uFEFF', rowsToCsv(rows)], { type: 'text/csv;charset=utf-8;' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileName}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Firefox and Safari cancel a download whose URL is revoked in the same task as the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const COPY_FORMATS = [
  { name: 'Markdown', format: rowsToMarkdown },
  { name: 'JSON', format: (rows: readonly ExportRow[]) => JSON.stringify(rows, null, 2) },
  { name: 'CSV', format: rowsToCsv },
] as const;

export interface ExportMenuProps {
  /** Built when the menu is used, so a long list costs nothing until then. */
  readonly getRows: () => readonly ExportRow[];
  /** File name without its extension. */
  readonly fileName: string;
  readonly label?: string | undefined;
  readonly accessibleLabel?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly size?: ButtonProps['size'];
  readonly className?: string | undefined;
}

export function ExportMenu({
  getRows,
  fileName,
  label = 'Export',
  accessibleLabel,
  disabled = false,
  size = 'sm',
  className,
}: ExportMenuProps) {
  const menu = usePopoverMenu({ align: 'right', width: 192 });
  const [copied, setCopied] = useState<string | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(resetTimer.current), []);

  const copy = (name: string, text: string) => {
    copyToClipboard(text, () => {
      setCopied(name);
      announce(`Copied as ${name}`);
      clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setCopied(null), 1800);
    });
    menu.close();
  };

  return (
    <>
      <Button
        ref={menu.anchorRef}
        tabIndex={0}
        variant="default"
        size={size}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-label={accessibleLabel}
        onClick={menu.toggle}
        className={className}
      >
        {copied ? <CheckIcon aria-hidden="true" className="size-3.5 text-good" /> : null}
        {copied ? `Copied ${copied}` : label}
        {copied ? null : <ChevronDownIcon aria-hidden="true" className="size-3.5 text-ink3" />}
      </Button>
      <PopoverMenuPanel
        menu={menu}
        role="menu"
        aria-label={accessibleLabel ?? label}
        className="py-1"
      >
        {COPY_FORMATS.map(({ name, format }) => (
          <button
            key={name}
            type="button"
            tabIndex={0}
            role="menuitem"
            onClick={() => copy(name, format(getRows()))}
            className={popoverMenuItemClass()}
          >
            <CopyIcon aria-hidden="true" className="size-3.5 text-ink3" />
            Copy as {name}
          </button>
        ))}
        <button
          type="button"
          tabIndex={0}
          role="menuitem"
          onClick={() => {
            downloadCsv(getRows(), fileName);
            menu.close();
          }}
          className={popoverMenuItemClass()}
        >
          <DownloadIcon aria-hidden="true" className="size-3.5 text-ink3" />
          Download CSV
        </button>
      </PopoverMenuPanel>
    </>
  );
}
