/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DesignProblemsPage } from './DesignProblemsPage';

// Mock ReactFlow so we don't need full canvas WebGL / DOM measurement in test
vi.mock('@xyflow/react', async () => {
  const actual = await vi.importActual<any>('@xyflow/react');
  return {
    ...actual,
    ReactFlow: ({ nodes, children, ...props }: any) => (
      <div data-testid="mock-react-flow" data-nodes-count={nodes.length} {...props}>
        {nodes.map((node: any) => (
          <div key={node.id} data-testid={`flow-node-${node.id}`}>
            {node.data?.problem?.title}
          </div>
        ))}
        {children}
      </div>
    ),
    Panel: ({ children, className }: any) => <div className={className}>{children}</div>,
    Background: () => <div data-testid="flow-background" />,
  };
});

describe('DesignProblemsPage', () => {
  it('renders the Design Problem Atlas with all 30 problem cards and header chrome', () => {
    const onBack = vi.fn();
    render(<DesignProblemsPage onBack={onBack} />);

    expect(screen.getByText('Design Problem Atlas')).toBeTruthy();
    expect(screen.getByText('Design Motion · 30')).toBeTruthy();

    const flow = screen.getByTestId('mock-react-flow');
    expect(flow.getAttribute('data-nodes-count')).toBe('30');
    expect(screen.getByTestId('flow-node-prep-design-lru-cache')).toBeTruthy();
  });
});
