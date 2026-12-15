/** @vitest-environment happy-dom */
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { trapSheetTab } from './pokerFocusTrap';

function sheet(html: string): HTMLElement {
  const root = document.createElement('div');
  root.setAttribute('role', 'dialog');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

function tab(root: HTMLElement, shiftKey = false) {
  const preventDefault = vi.fn();
  trapSheetTab(
    { key: 'Tab', shiftKey, preventDefault } as unknown as ReactKeyboardEvent<HTMLElement>,
    root,
  );
  return preventDefault;
}

const byId = (id: string) => document.getElementById(id) as HTMLElement;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('trapSheetTab', () => {
  it('wraps Tab from an untabbable element at the end of the sheet instead of letting it walk out', () => {
    const root = sheet(
      '<button id="first">Close</button><button id="last">Join</button><p id="edge" tabindex="-1">Status</p>',
    );
    byId('edge').focus();
    expect(tab(root)).toHaveBeenCalled();
    expect(document.activeElement).toBe(byId('first'));
  });

  it('wraps Shift+Tab from an untabbable element at the start', () => {
    const root = sheet(
      '<h2 id="edge" tabindex="-1">Session</h2><button id="first">Close</button><button id="last">Join</button>',
    );
    byId('edge').focus();
    expect(tab(root, true)).toHaveBeenCalled();
    expect(document.activeElement).toBe(byId('last'));
  });

  it('leaves Tab to the browser inside the sheet and brings focus back in from outside', () => {
    const root = sheet('<button id="first">Close</button><button id="last">Join</button>');
    byId('first').focus();
    expect(tab(root)).not.toHaveBeenCalled();

    const outside = document.createElement('button');
    document.body.prepend(outside);
    outside.focus();
    expect(tab(root)).toHaveBeenCalled();
    expect(document.activeElement).toBe(byId('first'));
  });
});
