// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlertError, formatAlertErrorDiagnostics } from './AlertError';
import { AuditDiffViewer, computeSimpleLineDiff } from './AuditDiffViewer';
import { BannerStack, BannerStackCard, BannerStackProvider, useBannerStack } from './BannerStack';
import { Dropzone, formatDropzoneBytes, validateDropzoneFile } from './Dropzone';
import { LiveButton } from './LiveButton';
import { MultiSelect } from './MultiSelect';
import { NoPermission } from './NoPermission';
import { NoSearchResults } from './NoSearchResults';
import { SkipToContent } from './SkipToContent';
import { SteppedFlow, SteppedFlowHeader } from './SteppedFlow';
import { buildTraceRows, formatTraceDuration, TraceWaterfall } from './TraceWaterfall';
import { flattenTreeNodes, TreeView } from './TreeView';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function BannerSeeder() {
  const { addBanner, dismissBanner } = useBannerStack();
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() =>
        addBanner({
          id: 'notice-1',
          priority: 5,
          content: (
            <BannerStackCard
              title="System notice"
              description="Maintenance tonight"
              onDismiss={() => dismissBanner('notice-1')}
            />
          ),
        })
      }
    >
      Push notice
    </button>
  );
}

describe('promoted studio primitives', () => {
  it('LiveButton polls onRefresh at interval when live', async () => {
    vi.useFakeTimers();
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    render(
      <LiveButton
        live
        onToggle={() => undefined}
        onRefresh={onRefresh}
        refreshOnStart={false}
        intervalMs={2000}
      />,
    );
    expect(onRefresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2100);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('SkipToContent targets main landmark', () => {
    render(<SkipToContent href="#main" />);
    expect(screen.getByRole('link', { name: 'Skip to content' }).getAttribute('href')).toBe(
      '#main',
    );
  });

  it('NoPermission surfaces action and permission key', () => {
    render(<NoPermission resourceText="export ledger" permission="ledger:export" isFullPage />);
    expect(screen.getByRole('alert').textContent).toContain('ledger:export');
  });

  it('NoSearchResults echoes query and resets filter', () => {
    const onReset = vi.fn();
    render(<NoSearchResults searchString="SKU-42" onResetFilter={onReset} />);
    expect(screen.getByRole('status').textContent).toContain('SKU-42');
    fireEvent.click(screen.getByRole('button', { name: 'Reset filter' }));
    expect(onReset).toHaveBeenCalledOnce();
  });

  it('AlertError normalizes 503 and builds diagnostics', () => {
    expect(formatAlertErrorDiagnostics({ message: 'boom', requestId: 'r1' })).toContain('r1');
    render(<AlertError subject="Load failed" error="HTTP 503 unavailable" requestId="r1" />);
    expect(screen.getByRole('alert').textContent).toContain('503 Service Temporarily Unavailable');
  });

  it('BannerStack adds and dismisses notices', () => {
    render(
      <BannerStackProvider>
        <BannerSeeder />
        <BannerStack />
      </BannerStackProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Push notice' }));
    expect(screen.getByText('System notice')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('System notice')).toBeNull();
  });

  it('Dropzone validates size/type and handles upload trigger', () => {
    expect(formatDropzoneBytes(1500)).toBe('1.5 KB');
    const bad = new File(['x'.repeat(200)], 'x.exe', { type: 'application/octet-stream' });
    expect(validateDropzoneFile(bad, { maxFileSize: 100, accept: ['.csv'] })).toHaveLength(2);
    const onUpload = vi.fn();
    render(
      <Dropzone
        files={[{ id: '1', file: new File(['a'], 'ok.csv', { type: 'text/csv' }), errors: [] }]}
        onFilesChange={() => undefined}
        onUpload={onUpload}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Upload files' }));
    expect(onUpload).toHaveBeenCalledOnce();
  });

  it('MultiSelect selects options and creates custom items', () => {
    const onChange = vi.fn();
    render(
      <MultiSelect
        options={[{ value: 'ops', label: 'Ops' }]}
        values={[]}
        creatable
        onValuesChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'Ops' }));
    expect(onChange).toHaveBeenCalledWith(['ops']);
  });

  it('TreeView expands branches and selects nodes', () => {
    const tree = [{ id: 'a', name: 'Root', children: [{ id: 'b', name: 'Leaf' }] }];
    expect(flattenTreeNodes(tree, new Set(['a']))).toHaveLength(2);
    const onSelect = vi.fn();
    render(<TreeView data={tree} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('treeitem', { name: 'Root' }));
    fireEvent.click(screen.getByRole('treeitem', { name: 'Leaf' }));
    expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'b' }));
  });

  it('SteppedFlow navigates steps cleanly', () => {
    const onStep = vi.fn();
    render(
      <SteppedFlow
        steps={[
          { id: '1', label: 'One' },
          { id: '2', label: 'Two' },
        ]}
        currentStep="1"
        onStepChange={onStep}
      >
        <SteppedFlowHeader title="Setup" />
      </SteppedFlow>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onStep).toHaveBeenCalledWith('2');
  });

  it('TraceWaterfall renders hierarchical spans and formats durations', () => {
    expect(formatTraceDuration(1500)).toBe('1.50s');
    const spans = [
      { id: 's1', parentId: null, name: 'Run', startMs: 0, endMs: 500, status: 'ok' as const },
    ];
    expect(buildTraceRows(spans, new Set()).rows).toHaveLength(1);
    render(<TraceWaterfall spans={spans} />);
    expect(screen.getByText('Run')).toBeTruthy();
  });

  it('AuditDiffViewer compares fields and raw lines', () => {
    expect(computeSimpleLineDiff('a', 'b')).toEqual([
      { kind: 'removed', text: 'a' },
      { kind: 'added', text: 'b' },
    ]);
    render(<AuditDiffViewer fields={[{ path: 'rate', before: 5, after: 10 }]} />);
    expect(screen.getByText('rate')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
  });
});
