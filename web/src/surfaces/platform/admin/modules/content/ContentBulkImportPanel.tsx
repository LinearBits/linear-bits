import { useRef, useState } from 'react';
import { DownloadIcon, Loader2Icon, UploadIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { importContentRows } from '@linearbits/shared/api/contentApi';
import { btnCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { consoleChrome } from '@admin/shell/console';
import { downloadTextFile } from '@admin/lib/csv';
import { refreshAdminCatalog } from './contentSelection';
import {
  CONTENT_IMPORT_MAX_BYTES,
  contentImportTemplate,
  parseContentImport,
  type ContentImportRow,
} from './contentImport';

const isDefiniteRejection = (status: number) =>
  status >= 400 && status < 500 && status !== 408 && status !== 425 && status !== 429;

export function ContentBulkImportPanel() {
  const runtime = useAppRuntime();
  const fileRequest = useRef(0);
  const [filename, setFilename] = useState('');
  const [rows, setRows] = useState<ContentImportRow[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [needsNewFile, setNeedsNewFile] = useState(false);

  const chooseFiles = (files: FileList | null | undefined) => {
    if (!files || files.length === 0 || saving) return;
    if (files.length !== 1) {
      fileRequest.current += 1;
      setFilename('');
      setRows([]);
      setError('Choose one file at a time');
      setNotice('');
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
    setError('');
    setNotice('');
    setNeedsNewFile(false);
    if (file.size > CONTENT_IMPORT_MAX_BYTES) {
      setError('File is too large (max 512 KiB)');
      return;
    }
    try {
      const content = await file.text();
      if (request !== fileRequest.current) return;
      setRows(parseContentImport(file.name, content));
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
      const result = await importContentRows(rows);
      if (!result.ok) {
        if (isDefiniteRejection(result.status)) {
          setError(`${result.error}. No rows were saved. Choose a corrected file to try again.`);
          setNeedsNewFile(true);
          return;
        }
        throw new Error(result.error);
      }
      if (result.data?.created !== rows.length) {
        throw new Error('The server did not confirm every row');
      }
      setRows([]);
      setFilename('');
      setNotice(`${result.data.created} new content rows created as drafts.`);
      refreshAdminCatalog(runtime);
    } catch (cause) {
      setRows([]);
      setNeedsNewFile(true);
      setError(
        `${cause instanceof Error ? cause.message : 'Import failed'}. Refresh the catalog to check for saved rows before trying again.`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-2" aria-busy={saving}>
      <h3 className={consoleChrome.metaLabel}>Bulk import courses and problems</h3>
      <p className="text-xs text-ink3">
        Upload up to 100 new course, topic, and problem rows from CSV or JSON. Existing IDs are
        rejected. Topics need a courseId; problems need both courseId and topicId. Parents can
        already exist or be included in the file. Every row saves together, or none do. New problem
        items stay unpublished and default to Free access across Easy, Medium, and Hard (use the
        access column to override).
      </p>
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        onClick={() =>
          downloadTextFile(contentImportTemplate(), 'text/csv', 'content-import-template.csv')
        }
      >
        <DownloadIcon className="size-4" aria-hidden="true" />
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
          aria-label="Content import file"
          disabled={saving}
          onChange={(event) => {
            chooseFiles(event.target.files);
            event.target.value = '';
          }}
        />
      </label>
      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-xs text-ink3">
          {notice}
        </p>
      ) : null}
      {rows.length > 0 ? (
        <>
          <p className="text-xs text-ink">
            Ready to import {rows.length} {rows.length === 1 ? 'row' : 'rows'}.
          </p>
          <div className="overflow-x-auto rounded-lg border border-edge">
            <table className="w-full text-left text-xs" aria-label="Content import preview">
              <thead>
                <tr>
                  {(
                    ['type', 'id', 'title', 'courseId', 'topicId', 'difficulty', 'access'] as const
                  ).map((column) => (
                    <th key={column} className="border-b border-edge px-2 py-1">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 5).map((row, index) => (
                  <tr key={`${row.type}:${row.id}:${index}`}>
                    {(
                      [
                        'type',
                        'id',
                        'title',
                        'courseId',
                        'topicId',
                        'difficulty',
                        'access',
                      ] as const
                    ).map((column) => (
                      <td key={column} className="max-w-48 truncate px-2 py-1">
                        {row[column] ?? '—'}
                      </td>
                    ))}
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
    </section>
  );
}
