const ACTION_COLOR: Record<string, string> = {
  create: 'text-good',
  update: 'text-accent',
  delete: 'text-bad',
  publish: 'text-good',
  archive: 'text-warn',
  restore: 'text-good',
  credit_adjust: 'text-warn',
  role_change: 'text-warn',
  billing_change: 'text-warn',
  config_change: 'text-accent',
  impersonate: 'text-bad',
  anonymize: 'text-bad',
  force_logout: 'text-warn',
  reveal: 'text-ink3',
  export: 'text-ink3',
};

const ACTION_LABEL: Readonly<Record<string, string>> = {
  create: 'Created',
  update: 'Updated',
  delete: 'Deleted',
  publish: 'Published',
  unpublish: 'Unpublished',
  review: 'Sent to review',
  archive: 'Archived',
  restore: 'Restored',
  credit_adjust: 'Credit adjusted',
  role_change: 'Role changed',
  billing_change: 'Billing changed',
  config_change: 'Config changed',
  impersonate: 'Impersonated',
  anonymize: 'Anonymized',
  force_logout: 'Forced logout',
  export: 'Exported',
  reveal: 'Revealed',
};

export function actionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action.replace(/[._]/g, ' ');
}

/** Everything under `billing.` is money moving; grey read as "routine". */
export function actionColor(action: string): string {
  if (ACTION_COLOR[action]) return ACTION_COLOR[action];
  return action.startsWith('billing.') ? 'text-warn' : 'text-ink3';
}
