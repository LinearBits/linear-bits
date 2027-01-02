import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BotIcon, Loader2Icon, PlugIcon, ShieldCheckIcon } from 'lucide-react';
import { useAuth } from '@/platform/session/authContext';
import { ProductAuthGate } from '@/shell/auth/ProductAuthGate';
import { approveMcpOAuth, getMcpOAuthClient } from '@/platform/api/mcpApi';
import { Button } from '@linearbits/shared/ui/formControls';
import { permissionChoices } from '@/surfaces/account/mcp/mcpPermissions';

interface ConnectRequest {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scope: string;
  state: string;
  resource?: string;
}

function readRequest(search: string): ConnectRequest | null {
  const params = new URLSearchParams(search);
  const resource = params.get('resource');
  const single = [
    'resource',
    'client_id',
    'redirect_uri',
    'scope',
    'state',
    'response_type',
    'code_challenge',
    'code_challenge_method',
  ];
  if (single.some((key) => params.getAll(key).length > 1) || resource === '') return null;
  const clientId = params.get('client_id');
  const redirectUri = params.get('redirect_uri');
  const codeChallenge = params.get('code_challenge') ?? '';
  const codeChallengeMethod = params.get('code_challenge_method') ?? '';
  const hasAnyPkce = Boolean(codeChallenge || codeChallengeMethod);
  if (
    !clientId ||
    !redirectUri ||
    (hasAnyPkce && (!codeChallenge || codeChallengeMethod !== 'S256')) ||
    (params.get('response_type') ?? 'code') !== 'code'
  ) {
    return null;
  }
  return {
    clientId,
    redirectUri,
    codeChallenge,
    codeChallengeMethod,
    scope: params.get('scope') ?? '',
    state: params.get('state') ?? '',
    ...(resource ? { resource } : {}),
  };
}

const CUSTOM_SCHEME_RE = /^[a-z][a-z0-9+.-]{1,63}$/;
const BLOCKED_REDIRECT_SCHEMES = new Set([
  'javascript',
  'data',
  'vbscript',
  'file',
  'blob',
  'about',
  'mailto',
  'tel',
  'ftp',
  'ftps',
  'ws',
  'wss',
  'view-source',
  'chrome',
  'chrome-extension',
  'moz-extension',
  'edge',
  'safari',
  'http',
  'https',
]);

function safeOAuthRedirectUrl(raw: string): string | null {
  if (!raw || raw.includes('#') || raw.includes('\\')) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.username || parsed.password) return null;
    const scheme = parsed.protocol.replace(/:$/, '').toLowerCase();
    if (scheme === 'https') return parsed.host ? parsed.toString() : null;
    const host = parsed.hostname;
    const loopback = host === '127.0.0.1' || host === 'localhost' || host === '[::1]';
    if (scheme === 'http') return loopback ? parsed.toString() : null;
    if (BLOCKED_REDIRECT_SCHEMES.has(scheme) || !CUSTOM_SCHEME_RE.test(scheme)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function denialUrl(redirectUri: string, state: string): string | null {
  try {
    const url = new URL(redirectUri);
    url.searchParams.set('error', 'access_denied');
    if (state) url.searchParams.set('state', state);
    return safeOAuthRedirectUrl(url.toString());
  } catch {
    return null;
  }
}

function redirectUriMatches(registered: readonly string[], requested: string): boolean {
  if (registered.includes(requested)) return true;
  let req: URL;
  try {
    req = new URL(requested);
  } catch {
    return false;
  }
  const host = req.hostname;
  const loopback = host === '127.0.0.1' || host === 'localhost' || host === '[::1]';
  if (req.protocol !== 'http:' || !loopback || req.username || req.password || req.hash) {
    return false;
  }
  return registered.some((candidate) => {
    try {
      const reg = new URL(candidate);
      return (
        reg.protocol === 'http:' &&
        reg.hostname === host &&
        reg.pathname === req.pathname &&
        reg.search === req.search &&
        !reg.username &&
        !reg.password &&
        !reg.hash
      );
    } catch {
      return false;
    }
  });
}

function hostOf(uri: string): string {
  try {
    const url = new URL(uri);
    return url.host || `${url.protocol}//`;
  } catch {
    return uri;
  }
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center bg-studio px-4 py-8">
      <section
        aria-labelledby="connect-title"
        className="flex min-w-0 flex-col gap-4 rounded-lg border border-border-default bg-surface-100 p-6 shadow-theme-sm"
      >
        {children}
      </section>
    </div>
  );
}

function ConnectionError({ message }: { message: string }) {
  return (
    <Shell>
      <h1 id="connect-title" className="text-base font-semibold text-ink">
        Can’t connect this app
      </h1>
      <p role="alert" className="text-sm text-ink2">
        {message}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <a
          href="/profile#integrations"
          className="inline-flex items-center rounded-md border border-border-control bg-control px-3 py-1.5 text-sm font-medium text-ink hover:border-border-control-hover hover:bg-surface-200"
        >
          MCP Hub & Integrations
        </a>
      </div>
    </Shell>
  );
}

export function ConnectAppPage() {
  const { loading, isAnonymous, userId, impersonating } = useAuth();
  const search = typeof window !== 'undefined' ? window.location.search : '';

  if (loading) {
    return (
      <Shell>
        <div role="status" className="flex items-center gap-3 text-sm text-ink2">
          <Loader2Icon className="size-4 animate-spin" aria-hidden />
          Loading…
        </div>
      </Shell>
    );
  }
  if (isAnonymous || !userId) {
    return (
      <ProductAuthGate
        headingLevel="h1"
        variant="pipeline"
        icon={<PlugIcon className="h-6 w-6" strokeWidth={1.5} />}
        eyebrow="Connect an assistant"
        title="Sign in to connect your assistant"
        lede="An AI assistant wants to connect to LinearBits. Sign in to review its permissions."
      />
    );
  }

  const request = readRequest(search);
  if (!request) {
    return (
      <ConnectionError message="This connection link is incomplete or invalid. Start again from your assistant." />
    );
  }

  return (
    <Consent
      key={JSON.stringify([userId, search, impersonating])}
      request={request}
      impersonating={Boolean(impersonating)}
    />
  );
}

function Consent({ request, impersonating }: { request: ConnectRequest; impersonating: boolean }) {
  const verification = useAccountQuery(
    accountQuery(
      ['mcp', 'oauth-client', request.clientId],
      () => getMcpOAuthClient(request.clientId),
      { staleTime: 0 },
    ),
  );
  const client = verification.data?.client;
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'allow' | 'deny' | null>(null);
  const submitting = useRef(false);
  const [selected, setSelected] = useState(() => {
    const initial =
      request.scope.trim() || 'profile:read learn:read workspace:read jobs:read erp:read';
    const scopes = new Set(initial.split(/\s+/).filter(Boolean));
    for (const passthrough of [
      'openid',
      'profile',
      'email',
      'offline_access',
      'mcp',
      'mcp:tools',
      'claudeai',
    ]) {
      scopes.delete(passthrough);
    }
    if (scopes.size === 0) {
      scopes.add('profile:read');
      scopes.add('learn:read');
      scopes.add('workspace:read');
      scopes.add('jobs:read');
      scopes.add('erp:read');
    }
    if (scopes.delete('jobs:write')) scopes.add('jobs:read');
    if (scopes.delete('learn:write')) scopes.add('learn:read');
    if (scopes.delete('workspace:write')) scopes.add('workspace:read');
    if (scopes.delete('erp:write')) scopes.add('erp:read');
    return scopes;
  });

  useEffect(
    () => () => {
      submitting.current = false;
    },
    [],
  );
  if (verification.isError)
    return (
      <ConnectionError message="LinearBits could not verify this app. Start again from your assistant." />
    );
  if (
    client &&
    (client.client_id !== request.clientId ||
      !redirectUriMatches(client.redirect_uris, request.redirectUri))
  ) {
    return (
      <ConnectionError message="This request does not match the app’s registration, so it was stopped." />
    );
  }
  if (
    client &&
    !request.codeChallenge &&
    client.token_endpoint_auth_method !== 'client_secret_basic' &&
    client.token_endpoint_auth_method !== 'client_secret_post'
  ) {
    return (
      <ConnectionError message="This app must use PKCE with S256 to connect. Start again from your assistant." />
    );
  }

  if (!client) {
    return (
      <Shell>
        <div role="status" className="flex items-center gap-3">
          <Loader2Icon className="size-5 shrink-0 animate-spin text-ink3" aria-hidden />
          <h1 id="connect-title" className="text-base font-semibold text-ink">
            Checking the app…
          </h1>
        </div>
      </Shell>
    );
  }

  const permissions = permissionChoices(request.scope, client.scopes_supported);
  if (!permissions) {
    return (
      <ConnectionError message="The requested permissions are unavailable for this account. Restart the connection with different permissions." />
    );
  }
  const { choices, unavailable } = permissions;
  const granted = choices.filter((p) => selected.has(p.scope)).map((p) => p.scope);
  const hasWriteChoices = choices.some((p) => p.isWrite);
  const allChoicesSelected = choices.length > 0 && choices.every((p) => selected.has(p.scope));

  const toggleAllScopes = () => {
    if (allChoicesSelected) {
      setSelected(new Set(choices.filter((p) => !p.isWrite).map((p) => p.scope)));
    } else {
      setSelected(new Set(choices.map((p) => p.scope)));
    }
  };

  const toggle = (scope: string, checked: boolean, impliesRead?: string) => {
    const next = new Set(selected);
    if (checked) {
      next.add(scope);
      if (impliesRead) next.add(impliesRead);
    } else {
      next.delete(scope);
      for (const c of choices) {
        if (c.impliesRead === scope) next.delete(c.scope);
      }
    }
    setSelected(next);
  };

  const allow = async () => {
    if (submitting.current || impersonating || !granted.length) return;
    submitting.current = true;
    setBusy('allow');
    setApprovalError(null);
    try {
      const { redirect } = await approveMcpOAuth({
        clientId: request.clientId,
        redirectUri: request.redirectUri,
        codeChallenge: request.codeChallenge,
        codeChallengeMethod: request.codeChallengeMethod,
        scope: granted.join(' '),
        ...(request.resource ? { resource: request.resource } : {}),
        state: request.state,
      });
      const safeRedirect = safeOAuthRedirectUrl(redirect);
      if (!safeRedirect) {
        submitting.current = false;
        setBusy(null);
        setApprovalError('Could not complete approval. Try again.');
        return;
      }
      if (submitting.current) window.location.assign(safeRedirect);
    } catch {
      submitting.current = false;
      setBusy(null);
      setApprovalError('Could not complete approval. Try again.');
    }
  };

  const deny = () => {
    if (submitting.current) return;
    const safeDenial = denialUrl(request.redirectUri, request.state);
    if (!safeDenial) {
      setApprovalError('Could not return to this app.');
      return;
    }
    submitting.current = true;
    setBusy('deny');
    window.location.assign(safeDenial);
  };

  return (
    <Shell>
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border-default bg-surface-75 text-ink">
          <BotIcon className="size-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 id="connect-title" className="heading-subSection text-ink [overflow-wrap:anywhere]">
              {client.client_name}
            </h1>
            {client.client_kind === 'cimd' ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-border-brand bg-brand-200/40 px-2 py-0.5 text-xs font-medium text-good">
                <ShieldCheckIcon className="size-3" aria-hidden />
                Verified metadata
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-foreground-light">
            wants to connect to your LinearBits account and redirect back to{' '}
            <span className="rounded border border-border-muted bg-field px-1.5 py-0.5 font-mono text-ink">
              {hostOf(request.redirectUri)}
            </span>
            .
          </p>
        </div>
      </div>

      {impersonating ? (
        <p
          role="alert"
          className="rounded-md border border-border-warning bg-warnbg px-3 py-2 text-xs text-warn"
        >
          Stop impersonating before connecting an AI assistant to an account.
        </p>
      ) : null}

      <fieldset className="flex flex-col gap-2">
        <div className="mb-1 flex items-center justify-between gap-2">
          <legend className="heading-meta text-foreground-lighter">Permissions</legend>
          {hasWriteChoices ? (
            <button
              type="button"
              onClick={toggleAllScopes}
              className="text-xs font-medium text-brand-500 hover:underline"
            >
              {allChoicesSelected ? 'Read-only only' : 'Select all (read & write)'}
            </button>
          ) : null}
        </div>
        {choices.map((perm) => {
          const checked = selected.has(perm.scope);
          return (
            <label
              key={perm.scope}
              className="flex cursor-pointer items-start gap-3 rounded-md border border-border-default bg-surface-75 p-3 transition-colors hover:border-border-strong hover:bg-surface-200/50"
            >
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-border-control bg-field"
                checked={checked}
                onChange={(e) => toggle(perm.scope, e.target.checked, perm.impliesRead)}
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-sm font-medium text-ink">
                  {perm.label}
                  <code className="rounded border border-border-muted bg-field px-1.5 py-0.5 font-mono text-[11px] text-foreground-light">
                    {perm.scope}
                  </code>
                </span>
                <span className="mt-0.5 block text-xs text-foreground-light">{perm.detail}</span>
              </span>
            </label>
          );
        })}
      </fieldset>

      {unavailable.length > 0 ? (
        <p className="text-xs text-foreground-lighter">
          Unavailable for this account: {unavailable.map((u) => u.label).join(', ')}.
        </p>
      ) : null}

      {approvalError ? (
        <p role="alert" className="text-xs text-bad">
          {approvalError}
        </p>
      ) : null}

      <div className="-mx-6 -mb-6 flex flex-wrap justify-end gap-2 rounded-b-lg border-t border-border-default bg-surface-75 px-6 py-3">
        <Button variant="ghost" disabled={busy !== null} onClick={deny}>
          Cancel
        </Button>
        <Button
          variant="primary"
          disabled={impersonating || granted.length === 0 || busy !== null}
          loading={busy === 'allow'}
          onClick={() => void allow()}
        >
          Allow access
        </Button>
      </div>
    </Shell>
  );
}
