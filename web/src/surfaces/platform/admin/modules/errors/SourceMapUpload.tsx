import { useState } from 'react';
import { Admonition } from '@linearbits/design/ui/Admonition';
import {
  FormCard,
  FormCardContent,
  FormCardFooter,
  FormItemLayout,
} from '@linearbits/design/ui/FormCard';
import { platformAuthRequest } from '@linearbits/shared/api/client';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';

export function SourceMapUpload() {
  const [release, setRelease] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  async function upload() {
    setBusy(true);
    setNotice('');
    let stored = 0;
    try {
      for (const file of files) {
        if (!file.name.endsWith('.js.map') || file.size > 8 * 1024 * 1024)
          throw new Error(`${file.name}: choose JavaScript maps up to 8 MiB.`);
        const asset = file.name.slice(0, -4);
        const response = await platformAuthRequest(
          `/api/admin/error-source-maps/${encodeURIComponent(release)}/${encodeURIComponent(asset)}`,
          { method: 'POST', body: await file.text() },
        );
        if (!response.ok) throw new Error(`${file.name}: ${response.error}`);
        stored += 1;
      }
      setNotice(
        `${stored} private maps stored. Refresh an issue to read its original source locations.`,
      );
    } catch (error) {
      setNotice(
        `${stored} maps stored. ${error instanceof Error ? error.message : 'Upload failed.'}`,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="rounded-[var(--radius)] border border-edge bg-surface">
      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink">
        Private source maps
      </summary>
      <FormCard className="rounded-none border-0 border-t border-edge">
        <FormCardContent>
          <p className="m-0 text-xs leading-5 text-ink3">
            Use the maps from the matching build release to translate minified browser stacks. Maps
            stay behind admin access and are never served as public assets.
          </p>
          <FormItemLayout
            layout="horizontal"
            label="Build release"
            description="Exact release identifier matching the deployed assets."
          >
            <input
              className={inputCls}
              aria-label="Source map release"
              placeholder="Exact build release"
              value={release}
              maxLength={60}
              disabled={busy}
              onChange={(event) => setRelease(event.target.value)}
            />
          </FormItemLayout>
          <FormItemLayout
            layout="horizontal"
            label="Source map files"
            description="Choose one or more .js.map files up to 8 MiB each."
          >
            <input
              type="file"
              aria-label="Private JavaScript source maps"
              accept=".map"
              multiple
              disabled={busy}
              onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
              className="min-w-0 max-w-full text-xs text-ink3"
            />
          </FormItemLayout>
          {notice ? (
            <Admonition type="note" layout="vertical" role="status" description={notice} />
          ) : null}
        </FormCardContent>
        <FormCardFooter dirty={files.length > 0}>
          <button
            tabIndex={0}
            className={btnCls}
            type="button"
            disabled={
              busy || files.length === 0 || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$/.test(release)
            }
            onClick={() => void upload()}
          >
            {busy ? 'Uploading…' : 'Store maps'}
          </button>
        </FormCardFooter>
      </FormCard>
    </details>
  );
}
