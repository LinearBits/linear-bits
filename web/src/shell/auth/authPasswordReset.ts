import { platformAuthRequest } from '@/platform/api/platformClient';

export async function requestForgotPassword(
  configured: boolean,
  email: string,
): Promise<{ error?: string }> {
  if (!configured) return { error: 'not-configured' };
  const res = await platformAuthRequest<{ ok: boolean }>('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  if (!res.ok) return { error: res.error };
  if (res.data?.ok !== true) return { error: 'invalid-response' };
  return {};
}

export async function submitResetPassword(
  configured: boolean,
  token: string,
  password: string,
  refreshProfile: () => Promise<unknown>,
  publishAuthChanged: () => void,
): Promise<{ error?: string }> {
  if (!configured) return { error: 'not-configured' };
  const res = await platformAuthRequest<{ ok: boolean }>('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
  if (!res.ok) return { error: res.error };
  if (res.data?.ok !== true) return { error: 'invalid-response' };
  await refreshProfile();
  publishAuthChanged();
  return {};
}
