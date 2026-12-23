import { useState, type MouseEvent } from 'react';
import { DownloadIcon, LockKeyholeIcon } from 'lucide-react';
import { apiUrl } from '@linearbits/shared/api/request';
import { profileCanAccessModule, resolveAdminRole } from '@linearbits/shared/permissions';
import { useAuth } from '@admin/shell/adminAuth';
import { btnCls } from '@admin/shell/forms/adminFormUi';

const BOOK_PATH = '/api/admin/books/problem-memory-rooms.pdf';

function unavailableMessage(status: number): string {
  if (status === 0) return 'Could not reach the server. Try the download again.';
  if (status === 401) return 'Your session expired. Sign in again to download the PDF.';
  if (status === 403) return 'Your account cannot download this PDF.';
  return 'The PDF is not available on this server right now.';
}

export function ProblemMemoryRoomsBookDownload() {
  const { profile, impersonating, loading, isAnonymous } = useAuth();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const role = resolveAdminRole(profile);
  if (
    loading ||
    isAnonymous ||
    impersonating ||
    (role !== 'owner' && role !== 'admin') ||
    !profileCanAccessModule(profile, 'content')
  )
    return null;

  const href = apiUrl(BOOK_PATH);

  // A plain link navigated the tab to the API's JSON error page whenever the
  // server had no PDF (503) or the session had lapsed. HEAD runs the same
  // checks without the body, so only a download that will succeed navigates;
  // the attachment disposition keeps the console on screen.
  const download = async (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    if (checking) return;
    setChecking(true);
    setError(null);
    let status = 0;
    try {
      const res = await fetch(href, { method: 'HEAD', credentials: 'include', cache: 'no-store' });
      status = res.status;
    } catch {
      status = 0;
    }
    setChecking(false);
    if (status >= 200 && status < 300) {
      window.location.assign(href);
      return;
    }
    setError(unavailableMessage(status));
  };

  return (
    <div className="mb-3 rounded-lg border border-edge bg-panel p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <LockKeyholeIcon aria-hidden="true" className="h-4 w-4" /> Problem Memory Rooms
          </p>
          <p className="mt-1 text-xs text-ink3">By Ahmed Abdelmaaboud · Admin-only PDF</p>
        </div>
        <a
          className={btnCls}
          href={href}
          aria-busy={checking || undefined}
          onClick={(event) => void download(event)}
        >
          <DownloadIcon aria-hidden="true" className="h-3.5 w-3.5" />{' '}
          {checking ? 'Checking…' : 'Download Problem Memory Rooms'}
        </a>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-[11px] text-bad">
          {error}
        </p>
      ) : null}
    </div>
  );
}
