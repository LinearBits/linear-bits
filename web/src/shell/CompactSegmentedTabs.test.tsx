/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { CircleIcon } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { CompactSegmentedTabs, type CompactSegmentedTab } from './CompactSegmentedTabs';

const tabs: (CompactSegmentedTab & { id: string })[] = [
  { id: 'one', label: 'One', meta: 'alpha', color: '#22c55e', Icon: CircleIcon },
  { id: 'two', label: 'Two', meta: 'beta', color: '#6b8cff', Icon: CircleIcon },
  { id: 'three', label: 'Three', meta: 'gamma', color: '#f59e0b', Icon: CircleIcon },
];

function Harness({ role = 'tablist' }: { role?: 'tablist' | 'group' }) {
  const [active, setActive] = useState('one');
  return (
    <CompactSegmentedTabs
      tabs={tabs}
      activeKey={active}
      keyFor={(tab) => tab.id}
      onSelect={(tab) => setActive(tab.id)}
      ariaLabel="Test tabs"
      role={role}
    />
  );
}

describe('CompactSegmentedTabs', () => {
  it('supports roving arrow, home, and end navigation', () => {
    render(<Harness />);
    const one = screen.getByRole('tab', { name: /One/ });
    fireEvent.keyDown(one, { key: 'ArrowRight' });
    const two = screen.getByRole('tab', { name: /Two/ });
    expect(two.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(two);

    fireEvent.keyDown(two, { key: 'End' });
    const three = screen.getByRole('tab', { name: /Three/ });
    expect(three.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(three, { key: 'Home' });
    expect(one.getAttribute('aria-selected')).toBe('true');
  });

  it('keeps roving focus state aligned after click selection', () => {
    render(<Harness />);
    const one = screen.getByRole('tab', { name: /One/ });
    const two = screen.getByRole('tab', { name: /Two/ });

    fireEvent.click(two);

    expect(two.getAttribute('aria-selected')).toBe('true');
    expect(two.tabIndex).toBe(0);
    expect(one.tabIndex).toBe(-1);
    expect(document.activeElement).toBe(two);
  });

  it('uses pressed state when rendered as a segmented group', () => {
    render(<Harness role="group" />);
    const one = screen.getByRole('button', { name: /One/ });
    expect(one.getAttribute('aria-pressed')).toBe('true');
  });
});
