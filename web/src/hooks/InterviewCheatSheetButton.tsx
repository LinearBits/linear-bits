import { useState } from 'react';
import { CheckIcon, FileDownIcon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { downloadText } from '@/lib/utils/downloadBlob';
import { useCompileInterviewCheatSheet } from '@/store/learn/interviewCheatSheet';

export function InterviewCheatSheetButton({
  className,
  label = 'Compile Cheat Sheet (.md)',
}: {
  className?: string;
  label?: string;
}) {
  const catalog = useLiveCatalog();
  const compile = useCompileInterviewCheatSheet(catalog);
  const [downloaded, setDownloaded] = useState(false);

  const handleCompile = () => {
    const markdown = compile();
    downloadText('linearbits-interview-cheat-sheet.md', markdown, 'text/markdown;charset=utf-8;');
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 1800);
  };

  return (
    <button
      tabIndex={0}
      type="button"
      data-testid="compile-interview-cheatsheet-btn"
      onClick={handleCompile}
      title="Compile your notes, gotchas, flagged problems, and bookmarks into a single Markdown cheat sheet"
      className={
        className ??
        'inline-flex items-center gap-1.5 rounded-md border border-accent/45 bg-accent-bg px-2.5 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/15 active:scale-[0.98]'
      }
    >
      {downloaded ? (
        <CheckIcon className="h-3.5 w-3.5 text-good" aria-hidden />
      ) : (
        <FileDownIcon className="h-3.5 w-3.5" aria-hidden />
      )}
      {downloaded ? 'Cheat sheet downloaded' : label}
    </button>
  );
}
