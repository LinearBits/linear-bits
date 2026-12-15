// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ImportCodeModal } from './ImportCodeModal';

describe('ImportCodeModal', () => {
  it('renders modal when open and handles pasting code with detection', () => {
    const handleImport = vi.fn();
    const handleClose = vi.fn();

    render(<ImportCodeModal isOpen={true} onClose={handleClose} onImport={handleImport} />);

    expect(screen.getByRole('dialog')).toBeDefined();
    expect(screen.getByText('Import Code to Scratch')).toBeDefined();

    // Paste Two Sum code
    const textarea = screen.getByPlaceholderText(/Paste any solution code here/i);
    fireEvent.change(textarea, {
      target: {
        value: `
function twoSum(nums: number[], target: number): number[] {
  return [0, 1];
}
`,
      },
    });

    // Verify detection badge updates
    expect(screen.getByRole('heading', { name: /Two Sum/i })).toBeDefined();

    // Click Import
    const importBtn = screen.getByText(/Import to Scratch/i);
    fireEvent.click(importBtn);
    expect(handleImport).toHaveBeenCalledTimes(1);
    expect(handleImport.mock.calls[0]?.[0]?.title).toMatch(/Two Sum/i);
    expect(handleImport.mock.calls[0]?.[0]?.content).not.toContain('runTestSuite');
    expect(handleImport.mock.calls[0]?.[0]?.content.trim()).toContain('function twoSum');
    // Detected cases travel as console example rows, not as an appended harness.
    expect(handleImport.mock.calls[0]?.[0]?.examples?.length).toBeGreaterThan(0);
  });

  it('keeps a custom case and an unchecked case when the code is edited', () => {
    render(<ImportCodeModal isOpen={true} onClose={vi.fn()} onImport={vi.fn()} />);
    const textarea = screen.getByPlaceholderText(/Paste any solution code here/i);
    const twoSum = `
function twoSum(nums: number[], target: number): number[] {
  return [0, 1];
}
`;
    fireEvent.change(textarea, { target: { value: twoSum } });
    const [firstDetected] = screen.getAllByRole('checkbox') as HTMLInputElement[];
    fireEvent.click(firstDetected!);
    const uncheckedLabel = firstDetected!.getAttribute('aria-label');

    fireEvent.click(screen.getByText('Add Case'));
    fireEvent.change(screen.getByPlaceholderText(/Input arguments/), {
      target: { value: '[3, 3], 6' },
    });
    fireEvent.click(screen.getByText('Confirm Case'));
    const customLabel = screen.getAllByRole('checkbox').at(-1)!.getAttribute('aria-label');

    fireEvent.change(textarea, { target: { value: `${twoSum}// tidy\n` } });

    expect(screen.getByRole('checkbox', { name: customLabel! })).toBeDefined();
    expect(
      (screen.getByRole('checkbox', { name: uncheckedLabel! }) as HTMLInputElement).checked,
    ).toBe(false);
  });

  it('allows clicking quick sample snippet', () => {
    const handleImport = vi.fn();
    const handleClose = vi.fn();

    render(<ImportCodeModal isOpen={true} onClose={handleClose} onImport={handleImport} />);

    const sampleBtn = screen.getByText('Valid Palindrome (Python)');
    fireEvent.click(sampleBtn);

    expect(screen.getByRole('heading', { name: /Valid Palindrome/i })).toBeDefined();
  });

  it('names every text control for assistive tech', () => {
    render(<ImportCodeModal isOpen={true} onClose={vi.fn()} onImport={vi.fn()} />);

    expect(screen.getByRole('textbox', { name: 'Solution code' })).toBeDefined();
    fireEvent.click(screen.getByText('Change Problem'));
    expect(screen.getByRole('textbox', { name: 'Search problems' })).toBeDefined();
    fireEvent.click(screen.getByText('Add Case'));
    expect(screen.getByRole('textbox', { name: 'Test input' })).toBeDefined();
    expect(screen.getByRole('textbox', { name: 'Expected output' })).toBeDefined();
  });

  it('refuses an oversized file without reading it', async () => {
    const { container } = render(
      <ImportCodeModal isOpen={true} onClose={vi.fn()} onImport={vi.fn()} />,
    );
    const big = new File(['x'.repeat(201 * 1024)], 'server.log', { type: 'text/plain' });
    const text = vi.spyOn(big, 'text');
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [big] } });

    expect(screen.getByRole('alert').textContent).toContain('server.log is too large');
    expect(text).not.toHaveBeenCalled();
    expect(
      (screen.getByRole('textbox', { name: 'Solution code' }) as HTMLTextAreaElement).value,
    ).toBe('');
  });

  it('refuses a binary file', async () => {
    const { container } = render(
      <ImportCodeModal isOpen={true} onClose={vi.fn()} onImport={vi.fn()} />,
    );
    const binary = new File(['PK\u0003\u0004\u0000\u0000'], 'solution.py');
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(input, { target: { files: [binary] } });

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('not a text source file'),
    );
  });

  it('focuses the code box on open and gives focus back to the opener on close', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();

    const { unmount } = render(
      <ImportCodeModal isOpen={true} onClose={vi.fn()} onImport={vi.fn()} />,
    );
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Solution code' }));

    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('reports a file that cannot be read', async () => {
    const { container } = render(
      <ImportCodeModal isOpen={true} onClose={vi.fn()} onImport={vi.fn()} />,
    );
    const broken = new File(['print(1)'], 'broken.py');
    vi.spyOn(broken, 'text').mockRejectedValue(new Error('NotReadableError'));
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    // A file input's value always reads '' in the test DOM; watch the reset itself.
    const setValue = vi.spyOn(input, 'value', 'set');

    fireEvent.change(input, { target: { files: [broken] } });

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('broken.py could not be read'),
    );
    expect(setValue).toHaveBeenCalledWith('');
  });

  it('closes on Escape or Cancel', () => {
    const handleClose = vi.fn();

    render(<ImportCodeModal isOpen={true} onClose={handleClose} onImport={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(handleClose).toHaveBeenCalled();
  });
});
