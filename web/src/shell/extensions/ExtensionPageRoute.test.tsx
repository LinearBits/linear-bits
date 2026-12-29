// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import extensionRoute from './extension.route';

vi.hoisted(() => vi.resetModules());

const siteState = vi.hoisted(() => ({ settled: true }));

vi.mock('@/platform/config/siteConfigContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/siteConfigContext')>();
  return {
    ...actual,
    useSiteConfig: () => ({ ...actual.useSiteConfig(), settled: siteState.settled }),
  };
});

const authState = vi.hoisted(() => ({
  userId: null as string | null,
  isAnonymous: false,
  profile: null as Record<string, unknown> | null,
}));

vi.mock('@/platform/session/authContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/session/authContext')>();
  return {
    ...actual,
    useAuthOptional: () =>
      authState.userId
        ? {
            configured: true,
            loading: false,
            authUnavailable: false,
            identityEpoch: 1,
            userId: authState.userId,
            profile: authState.profile,
            isAnonymous: authState.isAnonymous,
            impersonating: false,
            impersonatorEmail: null,
          }
        : null,
  };
});

vi.mock('@/lib/extensions/installedPacks', async () => {
  const { defineModule } = await import('@linearbits/sdk');
  const { Compass } = await import('lucide-react');
  const { createElement } = await import('react');
  const acmeModule = defineModule({
    id: 'acme',
    title: 'Acme',
    description: 'Acme pages',
    icon: Compass,
    category: 'Workspace',
    scope: 'personal',
    backendModules: [],
    pages: [
      {
        path: '',
        title: 'Acme Home',
        load: async () => {
          const { useModuleScreen } = await import('@linearbits/sdk/ui');
          function AcmeHome() {
            const screenInfo = useModuleScreen();
            return createElement('p', null, `Acme page body (${screenInfo?.moduleId ?? 'none'})`);
          }
          return { default: AcmeHome };
        },
      },
      {
        path: 'account',
        title: 'Acme Account',
        access: 'signed-in',
        load: async () => ({ default: () => createElement('p', null, 'Private body') }),
      },
      {
        path: 'beta',
        title: 'Acme Beta',
        featureFlag: 'ext_acme_beta',
        load: async () => ({ default: () => createElement('p', null, 'Beta body') }),
      },
      {
        path: 'play/:worldId',
        title: 'Acme World',
        load: async () => {
          const { Link, useParams } = await import('react-router-dom');
          function PlayWorldPage() {
            const { worldId } = useParams();
            return createElement(Link, { to: '/ext/acme' }, `World: ${worldId ?? ''}`);
          }
          return { default: PlayWorldPage };
        },
      },
    ],
  });
  const opsModule = defineModule({
    id: 'ops',
    title: 'Ops Studio',
    description: 'Operator only',
    icon: Compass,
    category: 'Operations',
    scope: 'personal',
    backendModules: [],
    access: 'admin',
    pages: [
      {
        path: '',
        title: 'Ops Home',
        load: async () => ({ default: () => createElement('p', null, 'Ops body') }),
      },
    ],
  });
  const modules = [acmeModule, opsModule];
  return {
    inTreePlatformModules: modules,
    installedPlatformModule: (id: string) => modules.find((m) => m.id === id),
    isInstalledPackActive: () => true,
  };
});

const { ExtensionPageRoute, extensionPageRest } = await import('./ExtensionPageRoute');
const { default: ExtensionPage } = await import('./ExtensionPageEntry');

function renderAt(path: string) {
  window.history.replaceState(null, '', path);
  return render(
    <ExtensionPageRoute notFound={<p>Not found</p>} loading={<p role="status">Loading</p>} />,
  );
}

afterEach(() => {
  siteState.settled = true;
  authState.userId = null;
  authState.isAnonymous = false;
  authState.profile = null;
  window.history.replaceState(null, '', '/');
});

describe('ExtensionPageRoute', () => {
  it('reads the path after /ext/', () => {
    expect(extensionPageRest('/ext/acme/stats')).toBe('acme/stats');
    expect(extensionPageRest('/ext')).toBe('');
    expect(extensionPageRest('/learn')).toBe('');
  });

  it('renders the Extensions Hub directory when visiting /ext bare', async () => {
    renderAt('/ext');
    expect(await screen.findByRole('heading', { name: 'Extensions Hub' })).toBeTruthy();
    expect(screen.getByText(/acme · @linearbits\/sdk/i)).toBeTruthy();
  });

  it('renders the owning page inside an extension frame and module screen scope', async () => {
    renderAt('/ext/acme');
    expect(await screen.findByText('Acme page body (acme)')).toBeTruthy();
  });

  it('answers unknown extension paths with the not-found page', () => {
    renderAt('/ext/nobody');
    expect(screen.getByText('Not found')).toBeTruthy();
  });

  it('hides a page whose extension flag is off', () => {
    renderAt('/ext/acme/beta');
    expect(screen.getByText('Not found')).toBeTruthy();
  });

  it('waits for the site config before judging an extension page', () => {
    siteState.settled = false;
    renderAt('/ext/acme/beta');
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.queryByText('Not found')).toBeNull();
  });

  it('asks a signed-out visitor to sign in for a signed-in page', () => {
    renderAt('/ext/acme/account');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(screen.queryByText('Private body')).toBeNull();
  });

  it('hides admin-gated module pages from non-admin viewers and opens them for admins', async () => {
    authState.userId = 'member-1';
    authState.profile = { id: 'member-1', role: 'user' };
    const nonAdmin = renderAt('/ext/ops');
    expect(screen.getByText('Not found')).toBeTruthy();
    expect(screen.queryByText('Ops body')).toBeNull();
    nonAdmin.unmount();

    authState.userId = 'admin-1';
    authState.profile = { id: 'admin-1', role: 'admin', is_admin: true };
    renderAt('/ext/ops');
    expect(await screen.findByText('Ops body')).toBeTruthy();
  });

  it('declares router: true and renders Link and useParams on extension pages', async () => {
    expect(extensionRoute.router).toBe(true);
    window.history.replaceState(null, '', '/ext/acme/play/arrayCity');
    render(
      <MemoryRouter initialEntries={['/ext/acme/play/arrayCity']}>
        <ExtensionPage />
      </MemoryRouter>,
    );
    const link = await screen.findByRole('link', { name: 'World: arrayCity' });
    expect(link.getAttribute('href')).toBe('/ext/acme');
  });
});
