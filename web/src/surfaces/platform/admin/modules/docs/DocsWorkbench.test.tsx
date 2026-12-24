/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ML_MODULES } from '@admin/modules/ml/mlModules';
import { DocsWorkbench } from './DocsWorkbench';
import {
  DOC_PAGES,
  HELPER_DETAILS,
  OTHER_PAD_HELPERS,
  RETIRED_PAD_CAPABILITIES,
  SYSTEM_COMPONENTS,
  parseDocId,
} from './docsContent';

afterEach(() => cleanup());

function renderDocs(path = '/docs') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <DocsWorkbench />
    </MemoryRouter>,
  );
}

describe('Docs module', () => {
  it('opens on ML and navigates with compact chapter tabs', () => {
    renderDocs();
    expect(screen.getByRole('main', { name: 'ML architecture' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Services & serving' }));
    expect(screen.getByRole('main', { name: 'Services & serving' })).toBeTruthy();
    expect(screen.getByText('What runs where')).toBeTruthy();
    expect(screen.getByText('linearml-gateway')).toBeTruthy();
    expect(screen.getByText('Retired means unavailable')).toBeTruthy();
    expect(screen.queryByText(/eligible artifact|promotion/i)).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Application' }));
    expect(screen.getByRole('main', { name: 'System map' })).toBeTruthy();
  });

  it('shows the shared interface parts working, with their rules', async () => {
    renderDocs('/docs?section=interface');
    expect(screen.getByRole('main', { name: 'Interface parts' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Edit contact' }));
    fireEvent.change(
      screen.getByLabelText('Name', { selector: 'input:not([id="interface-company"])' }),
      {
        target: { value: 'Mona' },
      },
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(screen.queryByRole('dialog', { name: 'Edit contact' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Delete workspace' }));
    const typed = within(screen.getByRole('alertdialog'));
    const confirm = typed.getByRole('button', { name: 'Delete workspace' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.change(typed.getByRole('textbox'), { target: { value: 'Example workspace' } });
    expect(confirm.disabled).toBe(false);

    const settings = within(screen.getByRole('form', { name: 'Example settings', hidden: true }));
    expect(settings.queryByRole('button', { name: 'Cancel', hidden: true })).toBeNull();

    expect(await screen.findByText('Buttons and links', { selector: 'h2' })).toBeTruthy();
  });

  it('keeps the Pad helper catalog aligned and opens details on demand', () => {
    expect(Object.keys(HELPER_DETAILS).sort()).toEqual(
      ML_MODULES.map((module) => module.id).sort(),
    );
    const listed = [
      ...ML_MODULES.map((module) => module.id),
      ...OTHER_PAD_HELPERS.map(([id]) => id),
    ];
    expect(new Set(listed).size).toBe(listed.length);
    expect(listed.filter((id) => RETIRED_PAD_CAPABILITIES.includes(id))).toEqual([]);
    renderDocs('/docs?section=models');
    expect(screen.getByRole('main', { name: 'Pad helpers' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Study planning 2' })).toBeTruthy();
    expect(screen.getByText('Retired capabilities')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Study time/ }));
    const dialog = screen.getByRole('dialog', { name: 'Study time' });
    expect(
      within(dialog).getByText('Dirichlet-smoothed hour-of-week slots with a uniform prior'),
    ).toBeTruthy();
    expect(
      within(dialog).getByRole('link', {
        name: 'ml/services/pad/src/linearml_pad/study_time/runtime.py',
      }),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close Study time' }));

    fireEvent.click(screen.getByRole('tab', { name: 'Operations 1' }));
    expect(screen.getByRole('button', { name: /Anomaly detection/ })).toBeTruthy();
  });

  it('explains hosted AI separately from self-owned models and embedding spaces', () => {
    renderDocs('/docs?section=ai-features');
    expect(screen.getByRole('main', { name: 'AI & embeddings' })).toBeTruthy();
    expect(screen.getByText('AI Coach request path')).toBeTruthy();
    expect(screen.getByText('English MiniLM-L6')).toBeTruthy();
    expect(screen.getByText('Deterministic hash vectors')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sources' }));
    expect(
      screen.getByRole('link', {
        name: 'backend/internal/domains/learning/learning/ai_gateway.go',
      }),
    ).toBeTruthy();
  });

  it('searches chapters, models, and components from one dialog', () => {
    renderDocs();
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.change(screen.getByPlaceholderText('Search implementation details'), {
      target: { value: 'anomaly' },
    });
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Search Docs' })).getByRole('button', {
        name: /Anomaly detection/,
      }),
    );
    expect(screen.getByRole('main', { name: 'Pad helpers' })).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Anomaly detection' })).toBeTruthy();
  });

  it('deep-links to component detail and keeps canonical sources reachable', () => {
    expect(new Set(SYSTEM_COMPONENTS.map((component) => component.id)).size).toBe(
      SYSTEM_COMPONENTS.length,
    );
    renderDocs('/docs?component=runner');
    const dialog = screen.getByRole('dialog', { name: 'Code runner & judge' });
    expect(within(dialog).getByText(/same-origin trusted runner proxy/)).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'docs/code-run.md' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close Code runner & judge' }));

    fireEvent.click(screen.getByRole('button', { name: 'Sources' }));
    expect(screen.getByRole('dialog', { name: 'System map sources' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'docs/ARCHITECTURE.md' })).toBeTruthy();
  });

  it('opens a model detail from a standalone model link', () => {
    renderDocs('/docs?model=plan_pacing');
    expect(screen.getByRole('main', { name: 'Pad helpers' })).toBeTruthy();
    const dialog = screen.getByRole('dialog', { name: 'Plan pacing' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close Plan pacing' }));
    expect(screen.getByRole('main', { name: 'Pad helpers' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Plan pacing' })).toBeNull();
  });

  it('falls back to ML for stale chapter links', () => {
    expect(parseDocId('retired-page')).toBe('ml');
    expect(new Set(DOC_PAGES.map((page) => page.id)).size).toBe(DOC_PAGES.length);
  });
});
