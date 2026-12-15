export function realtimeIdentityEpoch(identity: {
  userId: string | null;
  isAnonymous: boolean;
  impersonating: boolean;
}): string {
  return `${identity.isAnonymous ? 'anonymous' : 'account'}:${identity.userId ?? 'none'}:${identity.impersonating ? 'impersonating' : 'self'}`;
}
