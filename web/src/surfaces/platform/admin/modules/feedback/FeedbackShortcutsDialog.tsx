import { KeyboardIcon } from 'lucide-react';
import { Dialog } from '@admin/shell/overlays';

const SHORTCUTS: readonly (readonly [string, string])[] = [
  ['j / k', 'Next / previous report'],
  ['e', 'Resolve the open report'],
  ['a', 'Assign it to me'],
  ['t', 'Add a tag'],
  ['m', 'Merge into another report'],
  ['r', 'Reply'],
  ['/', 'Search the inbox'],
  ['?', 'Show these shortcuts'],
];

export function FeedbackShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={KeyboardIcon}
      title="Keyboard shortcuts"
      description="Active on the inbox whenever you are not typing in a field."
    >
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-xs">
        {SHORTCUTS.map(([keys, action]) => (
          <div key={keys} className="contents">
            <dt>
              <kbd className="rounded border border-edge bg-panel2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                {keys}
              </kbd>
            </dt>
            <dd className="text-ink2">{action}</dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
