export const HUMAN_GATE_AGENT = 'LinearPadHumanReleaseGate/1.0';

export function isProductionLinearPadOrigin(value) {
  try {
    return new URL(value).origin === 'https://linearbits.com';
  } catch {
    return false;
  }
}

export function isSignedInSession(body) {
  return Boolean(body?.id && body.is_anonymous !== true);
}

export function localReadingContains(serialized, itemId) {
  if (!serialized || !itemId) return false;
  try {
    const parsed = JSON.parse(serialized);
    return Number(parsed?.readings?.[itemId]) > 0;
  } catch {
    return false;
  }
}

export function serverReadsContain(body, itemId) {
  const rows = Array.isArray(body) ? body : body?.reads;
  return Array.isArray(rows) && rows.some((row) => row?.itemId === itemId);
}
