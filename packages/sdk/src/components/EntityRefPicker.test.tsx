// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EntityApi, PlatformHost } from '../host';
import type { EntityField, EntityRecord } from '../module';
import { createTestPlatformHost } from '../testing';
import { EntityRefPicker, useSdkRefLabels } from './EntityRefPicker';

afterEach(cleanup);

function makeSpyHost(recordsByEntity: Record<string, EntityRecord[]>) {
  const base = createTestPlatformHost({ entities: recordsByEntity });
  const getCalls: Array<{ entity: string; id: string }> = [];
  const listCalls: Array<{ entity: string; q?: string | undefined }> = [];
  const apis = new Map<string, EntityApi<EntityRecord>>();

  const host: PlatformHost = {
    ...base.host,
    entityApi<R extends EntityRecord = EntityRecord>(entity: string): EntityApi<R> {
      let cached = apis.get(entity);
      if (!cached) {
        const inner = base.host.entityApi(entity);
        cached = {
          entity,
          list: vi.fn(async (params) => {
            listCalls.push({ entity, q: params?.q });
            return inner.list(params);
          }),
          get: vi.fn(async (id, signal) => {
            getCalls.push({ entity, id });
            return inner.get(id, signal);
          }),
          create: inner.create.bind(inner),
          update: inner.update.bind(inner),
          remove: inner.remove.bind(inner),
        };
        apis.set(entity, cached);
      }
      return cached as unknown as EntityApi<R>;
    },
  };
  return { host, getCalls, listCalls };
}

describe('EntityRefPicker & useSdkRefLabels (F041 perf & isolation)', () => {
  it('does not re-fetch a deleted/missing record when search results update knownLabels', async () => {
    const { host, getCalls } = makeSpyHost({
      Customer: [
        { id: 'c1', name: 'Acme Corp' },
        { id: 'c2', name: 'Beta LLC' },
      ],
    });
    render(
      <EntityRefPicker
        host={host}
        entity="Customer"
        name="customerId"
        value="deleted-id"
        onChange={vi.fn()}
      />,
    );

    await waitFor(() => expect(getCalls).toEqual([{ entity: 'Customer', id: 'deleted-id' }]));

    // Opening dropdown loads list results and updates knownLabels, which must NOT trigger another get().
    const input = screen.getByRole('combobox');
    fireEvent.focus(input);
    expect(await screen.findByText('Acme Corp')).toBeTruthy();
    expect(getCalls).toHaveLength(1);
  });

  it('namespaces cached labels by entity and clears cache when entity or host changes', async () => {
    const first = makeSpyHost({
      Customer: [{ id: '1', name: 'Customer One' }],
      Vendor: [{ id: '1', name: 'Vendor One' }],
    });
    const { rerender } = render(
      <EntityRefPicker
        host={first.host}
        entity="Customer"
        name="refId"
        value="1"
        onChange={vi.fn()}
      />,
    );

    await waitFor(() =>
      expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('Customer One'),
    );

    // Switching entity with the same id must resolve Vendor One, never reuse Customer One.
    rerender(
      <EntityRefPicker
        host={first.host}
        entity="Vendor"
        name="refId"
        value="1"
        onChange={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('Vendor One'),
    );

    // Switching host (e.g. account/tenant change) must clear cached labels and re-resolve.
    const second = makeSpyHost({
      Vendor: [{ id: '1', name: 'Tenant B Vendor' }],
    });
    rerender(
      <EntityRefPicker
        host={second.host}
        entity="Vendor"
        name="refId"
        value="1"
        onChange={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('Tenant B Vendor'),
    );
  });

  it('deduplicates useSdkRefLabels fetches across rerenders when referenced ids are unchanged', async () => {
    const { host, listCalls } = makeSpyHost({
      Customer: [{ id: 'c1', name: 'Acme Corp' }],
    });
    const fields: EntityField[] = [
      { key: 'customerId', label: 'Customer', type: 'ref', refEntity: 'Customer' },
    ];

    function Probe({ records }: { records: readonly EntityRecord[] }) {
      const labels = useSdkRefLabels(host, [...fields], [...records]);
      return <div data-testid="lbl">{labels.get('c1') ?? ''}</div>;
    }

    const { rerender } = render(<Probe records={[{ id: 'r1', customerId: 'c1' }]} />);
    await waitFor(() => expect(screen.getByTestId('lbl').textContent).toBe('Acme Corp'));
    expect(listCalls).toHaveLength(1);

    // Re-render with fresh array references containing the same ref IDs: must NOT re-fetch.
    rerender(<Probe records={[{ id: 'r1', customerId: 'c1', title: 'Updated' }]} />);
    await Promise.resolve();
    expect(listCalls).toHaveLength(1);
  });
});
