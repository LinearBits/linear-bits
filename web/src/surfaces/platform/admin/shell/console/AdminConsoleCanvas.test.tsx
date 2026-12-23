/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BookOpenIcon, GaugeIcon, UsersIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import {
  adminColumnTemplate,
  AdminConsoleCanvas,
  resolveAdminPanelSizing,
  type AdminConsoleCanvasProps,
} from './AdminConsoleCanvas';
import type { AdminPanelColumn } from './adminConsoleLayout';
import type { AdminChannelDef, AdminLayoutPreset } from './types';
import { useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { ToastProvider } from '@admin/shell/ToastProvider';

const channels: AdminChannelDef[] = [
  { kind: 'metrics', label: 'Metrics', icon: GaugeIcon, accent: '#34d399' },
  { kind: 'users', label: 'Users', icon: UsersIcon, accent: '#a78bfa' },
  { kind: 'ledger', label: 'Ledger', icon: BookOpenIcon, accent: '#60a5fa' },
];

// `focus` only rearranges what `overview` shows; `history` adds the ledger.
const presets: AdminLayoutPreset[] = [
  {
    id: 'overview',
    label: 'Overview',
    columns: [
      { kinds: ['metrics'], weight: 0.4 },
      { kinds: ['users'], weight: 0.6 },
    ],
  },
  { id: 'focus', label: 'Focus', columns: [{ kinds: ['users', 'metrics'], weight: 1 }] },
  {
    id: 'history',
    label: 'History',
    columns: [{ kinds: ['ledger', 'users'], weight: 1 }],
    info: { summary: 'Everything that changed.', points: ['Newest first.'] },
  },
];

const props: AdminConsoleCanvasProps = {
  moduleId: 'system-config',
  title: 'Config',
  subtitle: 'Platform controls',
  channels,
  presets,
  defaultPresetId: 'overview',
  renderPanel: (kind) => <p>{kind} body</p>,
  barExtra: (
    <button tabIndex={0} type="button">
      Refresh now
    </button>
  ),
};

function renderCanvas(ui: ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

function renderedPanelNames() {
  return screen
    .getAllByRole('region')
    .map((region) => within(region).getByRole('heading', { level: 2 }).textContent);
}

async function flushFrame() {
  await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
}

function StatefulPanel({ label, dirty = false }: { label: string; dirty?: boolean }) {
  const [value, setValue] = useState('');
  useUnsavedChangesWarning(dirty);
  return (
    <label>
      {label}
      <input aria-label={label} value={value} onChange={(event) => setValue(event.target.value)} />
    </label>
  );
}

function BrokenPanel(): never {
  throw new Error('panel exploded');
}

describe('AdminConsoleCanvas', () => {
  let resize: (width: number, height: number) => void;

  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: false,
        media: '(max-width: 1023px)',
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
    let resizeCallback: ResizeObserverCallback | null = null;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resizeCallback = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    resize = (width, height) => {
      resizeCallback?.(
        [{ contentRect: { width, height } } as ResizeObserverEntry],
        {} as ResizeObserver,
      );
    };
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('offers only views that show something new, as plain tabs', () => {
    renderCanvas(<AdminConsoleCanvas {...props} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Config' })).toBeTruthy();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Overview',
      'History',
    ]);
    expect(renderedPanelNames()).toEqual(['Metrics panel', 'Users panel']);
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(
      'admin-system-config-view-tab-overview',
    );
    expect(screen.getByRole('button', { name: 'Refresh now' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    expect(renderedPanelNames()).toEqual(['Ledger panel', 'Users panel']);
    expect(localStorage.getItem('linear-pad.admin.console.system-config')).toBe(
      JSON.stringify({ version: 1, presetId: 'history' }),
    );
  });

  it('has no layout machinery: no panel menu, reorder, collapse or maximize', () => {
    renderCanvas(<AdminConsoleCanvas {...props} />);

    expect(screen.queryByRole('button', { name: 'Customize panels' })).toBeNull();
    const panel = screen.getAllByRole('region')[0]!;
    expect(within(panel).queryAllByRole('button')).toHaveLength(0);
  });

  it('draws no tab strip when the module has a single view', () => {
    renderCanvas(<AdminConsoleCanvas {...props} presets={presets.slice(0, 2)} />);

    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
    expect(renderedPanelNames()).toEqual(['Metrics panel', 'Users panel']);
  });

  it('opens the default view for a stored id that is no longer a view', () => {
    localStorage.setItem(
      'linear-pad.admin.console.system-config',
      JSON.stringify({
        version: 1,
        presetId: 'focus',
        unplugged: ['metrics'],
        collapsed: ['panel:users'],
        maximizedId: 'panel:users',
        locked: true,
      }),
    );
    renderCanvas(<AdminConsoleCanvas {...props} />);

    // An old record cannot hide a panel any more: the arrangement state is gone.
    expect(screen.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(renderedPanelNames()).toEqual(['Metrics panel', 'Users panel']);
  });

  it('reopens the view the operator chose last', () => {
    localStorage.setItem(
      'linear-pad.admin.console.system-config',
      JSON.stringify({ version: 1, presetId: 'history' }),
    );
    renderCanvas(<AdminConsoleCanvas {...props} />);

    expect(screen.getByRole('tab', { name: 'History' }).getAttribute('aria-selected')).toBe('true');
  });

  it('isolates a crashed panel so its siblings remain usable', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderCanvas(
      <AdminConsoleCanvas
        {...props}
        renderPanel={(kind) => (kind === 'metrics' ? <BrokenPanel /> : <p>{kind} body</p>)}
      />,
    );

    expect(screen.getByRole('alert', { name: 'Metrics panel error' })).toBeTruthy();
    expect(screen.getByText('panel exploded')).toBeTruthy();
    expect(screen.getByText('users body')).toBeTruthy();
    consoleError.mockRestore();
  });

  it('asks before a view switch would discard a dirty panel, and stays put on cancel', () => {
    renderCanvas(
      <AdminConsoleCanvas
        {...props}
        renderPanel={(kind) => <StatefulPanel label={kind} dirty={kind === 'users'} />}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'users' }), {
      target: { value: 'draft' },
    });

    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    const dialog = screen.getByRole('dialog', { name: 'Discard unsaved changes?' });
    expect(dialog.textContent).toContain('Users has unsaved changes');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect((screen.getByRole('textbox', { name: 'users' }) as HTMLInputElement).value).toBe(
      'draft',
    );

    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Discard unsaved changes?' })).getByRole('button', {
        name: 'Switch view and discard',
      }),
    );
    expect(renderedPanelNames()).toEqual(['Ledger panel', 'Users panel']);
  });

  it('keeps a dirty panel that stays in its column without asking', () => {
    renderCanvas(
      <AdminConsoleCanvas
        {...props}
        presets={[
          {
            id: 'overview',
            label: 'Overview',
            columns: [
              { kinds: ['metrics'], weight: 0.5 },
              { kinds: ['users'], weight: 0.5 },
            ],
          },
          {
            id: 'history',
            label: 'History',
            columns: [
              { kinds: ['metrics'], weight: 0.5 },
              { kinds: ['ledger'], weight: 0.5 },
            ],
          },
        ]}
        renderPanel={(kind) => <StatefulPanel label={kind} dirty={kind === 'metrics'} />}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'metrics' }), {
      target: { value: 'kept' },
    });

    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(renderedPanelNames()).toEqual(['Metrics panel', 'Ledger panel']);
    expect((screen.getByRole('textbox', { name: 'metrics' }) as HTMLInputElement).value).toBe(
      'kept',
    );
  });

  it("folds a lone view's help into the module's About card", () => {
    renderCanvas(
      <AdminConsoleCanvas
        {...props}
        presets={[
          {
            ...presets[0]!,
            info: {
              summary: 'Two columns.',
              points: ['Save publishes everything.'],
              note: 'Audited.',
            },
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'About Config' }));
    const card = screen.getByRole('dialog');
    expect(card.textContent).toContain('Two columns.');
    expect(card.textContent).toContain('Save publishes everything.');
    expect(card.textContent).toContain('Audited.');
  });

  it('switches views straight away when nothing is dirty', () => {
    renderCanvas(<AdminConsoleCanvas {...props} />);

    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(renderedPanelNames()).toEqual(['Ledger panel', 'Users panel']);
  });

  it('normalizes column widths across the view', () => {
    const singleColumn: AdminPanelColumn[] = [{ id: 'remaining', weight: 0.55, panels: [] }];
    expect(adminColumnTemplate(singleColumn)).toBe('minmax(15rem, 100fr)');

    const { container } = renderCanvas(<AdminConsoleCanvas {...props} />);
    act(() => resize(1200, 336));
    expect(
      (container.querySelector('.admin-panel-grid__layout') as HTMLElement).style
        .gridTemplateColumns,
    ).toBe('minmax(15rem, 40fr) minmax(15rem, 60fr)');
  });

  it('gives leftover column height to the panels that own a scrolling surface', () => {
    const column = (kinds: string[]): AdminPanelColumn => ({
      id: 'column',
      weight: 1,
      panels: kinds.map((kind) => ({
        id: `panel:${kind}`,
        data: { kind, title: kind, accent: '#000' },
      })),
    });
    const weights = new Map([
      ['list', 2],
      ['log', 1],
    ]);

    const mixed = resolveAdminPanelSizing(column(['filters', 'list']), new Set(['list']), weights);
    expect(mixed.map((slot) => [slot.panel.data.kind, slot.fills])).toEqual([
      ['filters', false],
      ['list', true],
    ]);
    // A lone filling panel claims all of the free space, whatever its weight.
    expect(mixed[1]?.grow).toBe(1);

    const shared = resolveAdminPanelSizing(
      column(['filters', 'list', 'log']),
      new Set(['list', 'log']),
      weights,
    );
    const shares = shared.filter((slot) => slot.fills).map((slot) => slot.grow);
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
    expect(shares[0]! / shares[1]!).toBeCloseTo(2);

    // A column that declares nothing still uses its height: its last panel grows.
    expect(
      resolveAdminPanelSizing(column(['filters', 'form']), new Set(), weights).map(
        (slot) => slot.fills,
      ),
    ).toEqual([false, true]);
    expect(mixed.map((slot) => slot.grow)).toEqual([0, 1]);
  });

  it('sizes content panels to their content and stretches only the filling ones', async () => {
    const { container } = renderCanvas(
      <AdminConsoleCanvas
        {...props}
        presets={[
          {
            id: 'overview',
            label: 'Overview',
            columns: [{ kinds: ['metrics', 'users'], weight: 1 }],
          },
        ]}
        channels={[
          { kind: 'metrics', label: 'Metrics', icon: GaugeIcon, accent: '#34d399' },
          {
            kind: 'users',
            label: 'Users',
            icon: UsersIcon,
            accent: '#a78bfa',
            weight: 3,
            fill: true,
          },
        ]}
      />,
    );
    act(() => resize(1200, 900));

    const slotFor = (kind: string) =>
      container.querySelector(`[data-panel-kind="${kind}"]`)?.parentElement as HTMLElement;
    expect(slotFor('metrics').dataset.fills).toBe('false');
    expect(slotFor('metrics').style.flex).toBe('0 0 auto');
    expect(slotFor('users').dataset.fills).toBe('true');
    expect(slotFor('users').style.flex).toBe('1 1 0%');
    expect(slotFor('users').style.minHeight).toBe('160px');

    act(() => resize(700, 900));
    await flushFrame();
    expect(slotFor('users').style.height).toBe('46vh');
    expect(slotFor('users').style.minHeight).toBe('14rem');
    expect(slotFor('users').style.maxHeight).toBe('28rem');
    expect(slotFor('metrics').style.height).toBe('');
  });

  it('can put the primary panel first when split columns stack on compact screens', async () => {
    renderCanvas(<AdminConsoleCanvas {...props} compactPanelOrder={['users', 'metrics']} />);
    expect(renderedPanelNames()).toEqual(['Metrics panel', 'Users panel']);

    act(() => resize(700, 900));
    await flushFrame();
    expect(renderedPanelNames()).toEqual(['Users panel', 'Metrics panel']);
  });

  it('keeps panel state while columns move into and out of the compact grid', async () => {
    renderCanvas(
      <AdminConsoleCanvas {...props} renderPanel={(kind) => <StatefulPanel label={kind} />} />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'users' }), {
      target: { value: 'kept' },
    });

    act(() => resize(700, 900));
    await flushFrame();
    act(() => resize(1200, 900));
    await flushFrame();
    expect((screen.getByRole('textbox', { name: 'users' }) as HTMLInputElement).value).toBe('kept');
  });

  it('keys persisted view state by module', () => {
    renderCanvas(<AdminConsoleCanvas {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    cleanup();

    renderCanvas(<AdminConsoleCanvas {...props} moduleId="billing" />);
    expect(screen.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });
});
