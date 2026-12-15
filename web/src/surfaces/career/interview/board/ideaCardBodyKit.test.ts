/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { trapDialogTab } from './ideaCardBodyKit';

function dialog(html: string): HTMLElement {
  const root = document.createElement('div');
  root.setAttribute('role', 'dialog');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

function tab(root: HTMLElement, shiftKey = false): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true });
  trapDialogTab(event, root);
  return event;
}

const byId = (id: string) => document.getElementById(id) as HTMLElement;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('trapDialogTab', () => {
  it('wraps Tab from an element Tab never lands on at the end of the dialog', () => {
    const root = dialog(
      '<button id="first">Close</button><button id="mid">Save</button><div id="edge" tabindex="-1">Preview</div>',
    );
    byId('edge').focus();
    const event = tab(root);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(byId('first'));
  });

  it('wraps Shift+Tab from an untabbable element at the start of the dialog', () => {
    const root = dialog(
      '<div id="edge" tabindex="-1">Title</div><button id="first">Close</button><button id="last">Save</button>',
    );
    byId('edge').focus();
    const event = tab(root, true);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(byId('last'));
  });

  it('leaves Tab to the browser while a stop lies ahead, even from an untabbable element', () => {
    const root = dialog(
      '<button id="first">Close</button><div id="mid" tabindex="-1">Body</div><button id="last">Save</button>',
    );
    byId('mid').focus();
    const event = tab(root);
    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(byId('mid'));
  });

  it('wraps at the last stop and brings focus back in from outside', () => {
    const root = dialog('<button id="first">Close</button><button id="last">Save</button>');
    byId('last').focus();
    expect(tab(root).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(byId('first'));

    const outside = document.createElement('button');
    document.body.prepend(outside);
    outside.focus();
    expect(tab(root, true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(byId('last'));
  });

  it('keeps focus where it is in a dialog with no stops', () => {
    const root = dialog('<p>Nothing to press</p>');
    expect(tab(root).defaultPrevented).toBe(true);
  });
});
