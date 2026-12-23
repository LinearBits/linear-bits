import { useRef, useState } from 'react';
import { Loader2Icon, UploadIcon } from 'lucide-react';
import { btnCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { downloadTextFile } from './resourceExport';
import { bulkCreateResource, type ResourceMeta, type ResourceRow } from './resourceApi';
import { IMPORT_MAX_BYTES, importTemplate, parseResourceImport } from './resourceImport';

const isDefiniteRejection = (status: number) =>
  status >= 400 && status < 500 && status !== 408 && status !== 425 && status !== 429;

export function ResourceImportPanel({
  meta,
  onImported,
}: {
  meta: ResourceMeta;
  onImported: (count: number) => void;
}) {
  const fileRequest = useRef(0);
  const [filename, setFilename] = useState('');
  const [rows, setRows] = useState<ResourceRow[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [needsNewFile, setNeedsNewFile] = useState(false);

  const chooseFiles = (files: FileList | null | undefined) => {
    if (!files || files.length === 0 || saving) return;
    if (files.length !== 1) {
      fileRequest.current += 1;
      setFilename('');
      setRows([]);
      setColumns([]);
      setError('Choose one file at a time');
      setNeedsNewFile(false);
      return;
    }
    void chooseFile(files[0]);
  };

  const chooseFile = async (file: File | undefined) => {
    if (!file || saving) return;
    const request = ++fileRequest.current;
    setFilename(file.name);
    setRows([]);
    setColumns([]);
    setError('');
    setNeedsNewFile(false);
    if (file.size > IMPORT_MAX_BYTES) {
      setError('File is too large (max 512 KiB)');
      return;
    }
    try {
      const content = await file.text();
      if (request !== fileRequest.current) return;
      const preview = parseResourceImport(file.name, content, meta);
      setRows(preview.rows);
      setColumns(preview.columns);
    } catch (cause) {
      if (request !== fileRequest.current) return;
      setError(cause instanceof Error ? cause.message : 'Could not read the file');
    }
  };

  const submit = async () => {
    if (saving || needsNewFile || rows.length === 0) return;
    setSaving(true);
    setError('');
    try {
      const result = await bulkCreateResource(meta.name, rows);
      if (!result.ok) {
        if (isDefiniteRejection(result.status)) {
          setError(`${result.error}. No rows were saved. Choose a corrected file to try again.`);
          setNeedsNewFile(true);
          return;
        }
        throw new Error(result.error);
      }
      if (result.data.created !== rows.length)
        throw new Error('The server did not confirm every row');
      onImported(result.data.created);
    } catch (cause) {
      setRows([]);
      setColumns([]);
      setNeedsNewFile(true);
      setError(
        `${cause instanceof Error ? cause.message : 'Import failed'}. Refresh the table to check for saved rows before trying again.`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3" aria-busy={saving}>
      <p className="text-sm text-ink3">
        Add up to 100 new {meta.label.toLowerCase()} from CSV or a JSON array. Only writable columns
        are accepted. Every row saves together, or none do.
      </p>
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        onClick={() =>
          downloadTextFile(importTemplate(meta), 'text/csv', `${meta.name}-import-template.csv`)
        }
      >
        Download CSV template
      </button>
      <label
        className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-edge p-4 text-center text-sm text-ink3 hover:border-accent"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          chooseFiles(event.dataTransfer.files);
        }}
      >
        <UploadIcon className="size-5" aria-hidden="true" />
        <span>{filename || 'Choose or drop a CSV or JSON file'}</span>
        <span className="text-xs">Maximum 100 rows · 512 KiB</span>
        <input
          type="file"
          accept=".csv,.json,text/csv,application/json"
          className="sr-only"
          aria-label="Import file"
          disabled={saving}
          onChange={(event) => {
            const files = event.target.files;
            chooseFiles(files);
            event.target.value = '';
          }}
        />
      </label>
      {error ? (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      ) : null}
      {rows.length > 0 ? (
        <>
          <p role="status" className="text-sm text-ink">
            Ready to import {rows.length} {rows.length === 1 ? 'row' : 'rows'} into {meta.name}.
          </p>
          <div className="overflow-x-auto rounded-lg border border-edge">
            <table className="w-full text-left text-xs" aria-label="Import preview">
              <thead>
                <tr>
                  {columns.map((name) => (
                    <th key={name} className="border-b border-edge px-2 py-1">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 5).map((row, index) => (
                  <tr key={index}>
                    {columns.map((name) => {
                      const value = row[name];
                      const sensitive = meta.fields.find((field) => field.name === name)?.sensitive;
                      return (
                        <td key={name} className="max-w-48 truncate px-2 py-1">
                          {sensitive
                            ? '•••'
                            : value == null
                              ? '—'
                              : typeof value === 'object'
                                ? JSON.stringify(value)
                                : String(value)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 5 ? <p className="text-xs text-ink3">Showing the first 5 rows.</p> : null}
        </>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        className={primaryBtnCls}
        disabled={saving || needsNewFile || rows.length === 0}
        onClick={() => void submit()}
      >
        {saving ? (
          <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <UploadIcon className="size-4" aria-hidden="true" />
        )}
        Import {rows.length} {rows.length === 1 ? 'row' : 'rows'}
      </button>
    </div>
  );
}
