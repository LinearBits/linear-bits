export interface DojoTokenGateState {
  gated: boolean;
  pending: boolean;
  hold: 'none' | 'wallet' | 'plan';
}

export function useDojoTokenGate(_gameId: string | undefined): DojoTokenGateState {
  return { gated: false, pending: false, hold: 'none' };
}
