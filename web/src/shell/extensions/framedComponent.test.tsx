// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { createElement, Suspense, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.resetModules());

vi.mock('@/lib/extensions/installedPacks', async () => {
  const { defineModule } = await import('@linearbits/sdk');
  const { Compass } = await import('lucide-react');
  const contacts = defineModule({
    id: 'contacts',
    title: 'Contacts',
    description: 'Contacts module.',
    icon: Compass,
    category: 'Workspace',
    scope: 'personal',
    backendModules: [],
    featureFlag: 'ext_contacts_enabled',
    pages: [{ path: '', title: 'Contacts', load: async () => ({ default: () => null }) }],
  });
  return {
    installedPluginPacks: [],
    inTreePlatformModules: [contacts],
    isInstalledPackActive: (id: string, isFlagEnabled: (key: string) => boolean) =>
      id === contacts.id && isFlagEnabled('ext_contacts_enabled'),
  };
});

vi.mock('./ExtensionFrame', () => ({
  useExtensionHostServices: () => ({
    viewer: { signedIn: true, staff: true },
    navigate: () => undefined,
    notify: () => undefined,
    isFlagEnabled: () => false,
  }),
  ExtensionFrame: ({ children }: { children: ReactNode }) => children,
}));

const { framedExtensionComponent } = await import('./framedComponent');

const load = async () => ({ default: () => createElement('p', null, 'Contacts view') });

function renderFramed(Component: ReturnType<typeof framedExtensionComponent>) {
  return render(
    <Suspense fallback={null}>
      <Component />
    </Suspense>,
  );
}

describe('framedExtensionComponent', () => {
  it('renders nothing while its module is switched off', () => {
    const { container } = renderFramed(framedExtensionComponent(load, 'contacts', 'Contacts'));
    expect(container.textContent).toBe('');
  });

  it('keeps admin views reachable while their module is off', async () => {
    renderFramed(
      framedExtensionComponent(load, 'contacts', 'Contacts', undefined, {
        ignoreModuleSwitch: true,
      }),
    );
    expect(await screen.findByText('Contacts view')).toBeTruthy();
  });

  it('still honors the view’s own flag when ignoring the module switch', () => {
    const { container } = renderFramed(
      framedExtensionComponent(load, 'contacts', 'Contacts', 'ext_contacts_beta', {
        ignoreModuleSwitch: true,
      }),
    );
    expect(container.textContent).toBe('');
  });
});
