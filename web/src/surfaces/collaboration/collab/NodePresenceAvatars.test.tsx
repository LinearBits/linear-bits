/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NodePresenceAvatars } from './NodePresenceAvatars';

describe('NodePresenceAvatars', () => {
  // aria-label on a role-less span is never announced.
  it('names who is on the panel as one labelled image', () => {
    render(
      <NodePresenceAvatars
        nodeId="n1"
        peers={[
          { id: 'a', name: 'Ada', color: '#f00', selection: ['n1'] },
          { id: 'g', name: 'Grace', color: '#0f0', selection: ['n1'] },
          { id: 'x', name: 'Elsewhere', color: '#00f', selection: ['n2'] },
        ]}
      />,
    );
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      '2 collaborators on this panel: Ada, Grace',
    );
  });
});
