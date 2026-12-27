import { requestConfirm } from '@/lib/chrome/confirmDialogStore';

export function confirmDeleteConversation(): Promise<boolean> {
  return requestConfirm({
    title: 'Delete conversation?',
    body: 'This conversation and its answers are deleted. This cannot be undone.',
    confirmLabel: 'Delete conversation',
  });
}
