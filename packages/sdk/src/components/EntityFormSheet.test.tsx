// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineEntitySurface } from '../module';
import { EntityFormSheet } from './EntityFormSheet';

afterEach(cleanup);

const longSurface = defineEntitySurface({
  id: 'products',
  entity: 'Product',
  title: 'Products',
  noun: 'Product',
  resource: 'products',
  titleField: 'name',
  fields: [
    { key: 'name', label: 'Product name', type: 'text', required: true },
    { key: 'sku', label: 'SKU', type: 'text', required: true },
    { key: 'price', label: 'Unit price', type: 'money', required: true },
    { key: 'barcode', label: 'Barcode', type: 'text' },
    { key: 'weight', label: 'Weight', type: 'number' },
    { key: 'notes', label: 'Notes', type: 'longtext' },
  ],
});

describe('EntityFormSheet tabbed layout', () => {
  it('renders DialogStepTabs and Back/Next/Create footer for long entity surfaces', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'p1', name: 'Widget', sku: 'W-1', price: 12 });
    const onSaved = vi.fn();

    render(
      <EntityFormSheet
        mode="create"
        surface={longSurface}
        api={{
          entity: 'Item',
          list: vi.fn(),
          get: vi.fn(),
          create,
          update: vi.fn(),
          remove: vi.fn(),
        }}
        host={null}
        onClose={vi.fn()}
        onSaved={onSaved}
        onError={vi.fn()}
      />,
    );

    expect(screen.getByRole('tab', { name: /Details/i }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('tab', { name: /Options/i }).getAttribute('aria-selected')).toBe(
      'false',
    );
    expect(screen.getByText('Step 1 of 2')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Product name/i), { target: { value: 'Widget' } });
    fireEvent.change(screen.getByLabelText(/SKU/i), { target: { value: 'W-1' } });
    fireEvent.change(screen.getByLabelText(/Unit price/i), { target: { value: '12' } });

    fireEvent.click(screen.getByRole('button', { name: /Next: Options/i }));
    expect(screen.getByRole('tab', { name: /Options/i }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByText('Step 2 of 2')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Barcode/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Product' }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Widget', sku: 'W-1', price: 12, barcode: '123456' }),
    );
    expect(onSaved).toHaveBeenCalledTimes(1);
  });
});
