import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  AnimBadge,
  AnimCell,
  AnimChip,
  AnimNode,
  AnimPulseDot,
  AnimQueue,
  AnimRow,
  AnimTable,
  DesignAnimShell,
} from './kit';

describe('DesignAnimKit primitives', () => {
  it('renders DesignAnimShell with operation badge and caption', () => {
    render(
      <DesignAnimShell op="get(B)" caption="Hash map finds B in O(1)">
        <div data-testid="art-content">Art</div>
      </DesignAnimShell>,
    );

    expect(screen.getByText('get(B)')).toBeTruthy();
    expect(screen.getByText('Hash map finds B in O(1)')).toBeTruthy();
    expect(screen.getByTestId('art-content')).toBeTruthy();
  });

  it('renders AnimNode with tag, label, sub and state', () => {
    const { container } = render(
      <AnimNode
        tag="cache"
        label="LRU Head"
        sub="key: 4"
        tone="accent"
        state="active"
      />,
    );

    expect(screen.getByText('cache')).toBeTruthy();
    expect(screen.getByText('LRU Head')).toBeTruthy();
    expect(screen.getByText('key: 4')).toBeTruthy();
    const article = container.querySelector('article');
    expect(article?.className).toContain('is-active');
  });

  it('renders AnimBadge with variants and status tone', () => {
    const { container } = render(
      <AnimBadge tone="good" variant="glow">
        O(1) HIT
      </AnimBadge>,
    );

    expect(screen.getByText('O(1) HIT')).toBeTruthy();
    const badge = container.querySelector('.danim-badge');
    expect(badge?.className).toContain('is-good');
    expect(badge?.className).toContain('is-glow');
  });

  it('renders AnimQueue with track items', () => {
    const { container } = render(
      <AnimQueue label="Available Slots" direction="row">
        <AnimCell tone="good" fill>1</AnimCell>
        <AnimCell tone="accent">2</AnimCell>
      </AnimQueue>,
    );

    expect(screen.getByText('Available Slots')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(container.querySelector('.danim-queue')?.className).toContain('is-row');
  });

  it('renders AnimTable with headers and rows', () => {
    render(
      <AnimTable headers={['Key', 'Value']}>
        <AnimRow active>
          <span>token_1</span>
          <span>allow</span>
        </AnimRow>
      </AnimTable>,
    );

    expect(screen.getByText('Key')).toBeTruthy();
    expect(screen.getByText('Value')).toBeTruthy();
    expect(screen.getByText('token_1')).toBeTruthy();
    expect(screen.getByText('allow')).toBeTruthy();
  });

  it('renders AnimPulseDot and AnimChip', () => {
    const { container } = render(
      <div>
        <AnimChip tone="warn">Syncing</AnimChip>
        <AnimPulseDot active tone="accent" />
      </div>,
    );

    expect(screen.getByText('Syncing')).toBeTruthy();
    expect(container.querySelector('.danim-pulse-dot')?.className).toContain('is-active');
  });
});
