/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import {
  IdeaLinkLabels,
  IdeaLinkSvg,
  IdeaLinkToolbar,
  type RenderedLink,
} from './IdeaBoardLinkLayer';
import type { IdeaLink } from './ideaBoardDocument';
import { linkChipText } from './ideaLinkStyle';

// Watched: each label that renders reads its chip text once.
vi.mock('./ideaLinkStyle', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ideaLinkStyle')>();
  return { ...actual, linkChipText: vi.fn(actual.linkChipText) };
});

const makeLink = (over: Partial<IdeaLink> = {}): IdeaLink => ({
  id: 'l1',
  source: 'a',
  target: 'b',
  label: '',
  path: 'bezier',
  color: 'accent',
  dash: 'solid',
  marker: 'end',
  animated: false,
  weight: null,
  relation: 'none',
  ...over,
});
const rendered = (link: IdeaLink, mid = { x: 50, y: 10 }): RenderedLink => ({
  link,
  geo: { d: `M 0 0 L ${mid.x * 2} ${mid.y * 2}`, mid, points: [] },
  folded: false,
});
const titles: Record<string, string> = { a: 'Hash map', b: 'Two Sum', c: 'Sorting' };
const titleOf = (id: string) => titles[id] ?? '';

const svgProps = {
  selectedLink: null,
  erasing: [] as string[],
  preview: null,
  guides: null,
  marquee: null,
  eraserTrail: null,
  animate: true,
  onSelectLink: () => {},
};
const group = (id: string) =>
  document
    .querySelector(`path.idea-board__link-hit[data-link-id="${id}"]`)!
    .closest('g') as SVGGElement;
const hit = (id: string) =>
  document.querySelector(`path.idea-board__link-hit[data-link-id="${id}"]`) as SVGPathElement;

afterEach(() => {
  vi.useRealTimers();
});

describe('IdeaLinkSvg', () => {
  it('thickens weighted links, tees "blocks" links and titles every hit path', () => {
    render(
      <IdeaLinkSvg
        {...svgProps}
        titleOf={titleOf}
        links={[
          rendered(makeLink({ id: 'w', weight: -0.644, relation: 'blocks', color: 'rose' })),
          rendered(makeLink({ id: 'plain', label: 'calls' })),
        ]}
      />,
    );
    const weighted = group('w');
    expect(weighted.dataset.weighted).toBeDefined();
    expect(weighted.dataset.relation).toBe('blocks');
    expect(weighted.style.getPropertyValue('--idea-link-boost')).toBe('0.97px');
    expect(weighted.querySelector('.idea-board__link-line')!.getAttribute('marker-end')).toBe(
      'url(#idea-tee-rose)',
    );
    expect(hit('w').querySelector('title')!.textContent).toBe(
      'Hash map → Two Sum · blocks · −0.644',
    );

    const plain = group('plain');
    expect(plain.dataset.weighted).toBeUndefined();
    expect(plain.getAttribute('style')).toBeNull();
    expect(plain.querySelector('.idea-board__link-line')!.getAttribute('marker-end')).toBe(
      'url(#idea-arrow-accent)',
    );
    expect(hit('plain').querySelector('title')!.textContent).toBe('Hash map → Two Sum · “calls”');
  });

  it('marches dotted links without the pulse dot, and only when motion is allowed', () => {
    const links = [
      rendered(makeLink({ id: 'dots', dash: 'dotted', animated: true })),
      rendered(makeLink({ id: 'solid', animated: true })),
    ];
    const { rerender } = render(<IdeaLinkSvg {...svgProps} links={links} />);
    const dots = group('dots').querySelector('.idea-board__link-line')!;
    expect(dots.classList.contains('idea-board__link-line--animated')).toBe(true);
    expect(dots.getAttribute('stroke-dasharray')).toBe('0.5 7.5');
    expect(group('dots').querySelector('.idea-board__link-pulse')).toBeNull();
    expect(group('solid').querySelector('.idea-board__link-pulse')).toBeTruthy();

    rerender(<IdeaLinkSvg {...svgProps} animate={false} links={links} />);
    expect(document.querySelector('.idea-board__link-line--animated')).toBeNull();
    expect(document.querySelector('.idea-board__link-pulse')).toBeNull();
  });

  it('emphasises links touching focused cards, dims the rest, and glows running links', () => {
    const links = [
      rendered(makeLink({ id: 'ab' })),
      rendered(makeLink({ id: 'bc', source: 'b', target: 'c' })),
      rendered(makeLink({ id: 'ca', source: 'c', target: 'a' })),
    ];
    const { rerender } = render(
      <IdeaLinkSvg
        {...svgProps}
        links={links}
        focusIds={new Set(['a'])}
        activeLinkIds={new Set(['bc'])}
      />,
    );
    expect(group('ab').dataset.focus).toBe('in');
    expect(group('ca').dataset.focus).toBe('in');
    expect(group('bc').dataset.focus).toBe('out');
    expect(group('bc').dataset.active).toBeDefined();
    expect(group('ab').dataset.active).toBeUndefined();
    expect(group('bc').querySelector('.idea-board__link-run--flow')).toBeTruthy();
    expect(group('ab').querySelector('.idea-board__link-run')).toBeNull();

    rerender(
      <IdeaLinkSvg
        {...svgProps}
        animate={false}
        links={links}
        focusIds={new Set()}
        activeLinkIds={new Set(['bc'])}
      />,
    );
    expect(group('ab').dataset.focus).toBeUndefined();
    // Reduced motion: still highlighted, no flow.
    expect(group('bc').querySelector('.idea-board__link-run')).toBeTruthy();
    expect(group('bc').querySelector('.idea-board__link-run--flow')).toBeNull();
  });
});

describe('IdeaLinkLabels', () => {
  it('draws signed weight badges and relation words', () => {
    const onSelectLink = vi.fn();
    render(
      <IdeaLinkLabels
        canEdit
        selectedLink={null}
        onSelectLink={onSelectLink}
        links={[
          rendered(makeLink({ id: 'pos', weight: 0.82 })),
          rendered(makeLink({ id: 'neg', weight: -0.644, label: 'slows' })),
          rendered(makeLink({ id: 'rel', relation: 'depends' })),
          rendered(makeLink({ id: 'none' })),
        ]}
      />,
    );
    const pos = screen.getByRole('button', { name: 'Edit connection, weight +0.82' });
    expect(pos.dataset.bare).toBeDefined();
    expect(pos.querySelector('.idea-link-weight')!.getAttribute('data-tone')).toBe('positive');

    const neg = screen.getByRole('button', {
      name: 'Edit connection slows, weight −0.644',
    });
    const badge = neg.querySelector('.idea-link-weight') as HTMLElement;
    expect(badge.textContent).toBe('−0.644');
    expect(badge.dataset.tone).toBe('negative');
    expect(badge.style.getPropertyValue('--idea-link-mag')).toBe('0.644');

    const rel = screen.getByRole('button', { name: 'Edit connection depends on' });
    expect(rel.querySelector('[data-relation-word]')!.textContent).toBe('depends on');

    // Nothing to say and not hovered: no chip at all.
    expect(document.querySelector('.idea-board__link-label[data-link-id="none"]')).toBeNull();

    fireEvent.click(rel);
    expect(onSelectLink).toHaveBeenCalledWith('rel');
  });

  it('re-renders a label only when its own link or card titles change', () => {
    const entries = [
      rendered(makeLink({ id: 'ab', source: 'a', target: 'b', label: 'uses' })),
      rendered(makeLink({ id: 'bc', source: 'b', target: 'c', label: 'then' })),
      rendered(makeLink({ id: 'ca', source: 'c', target: 'a', weight: 0.5 })),
    ];
    const names = { ...titles };
    // The board's handlers keep one identity.
    const onSelectLink = vi.fn();
    const view = () => (
      <IdeaLinkLabels
        canEdit
        selectedLink={null}
        onSelectLink={onSelectLink}
        links={[...entries]}
        // The board hands over a new lookup on every transaction.
        titleOf={(id) => names[id] ?? ''}
      />
    );
    const { rerender } = render(view());
    const reads = vi.mocked(linkChipText);
    reads.mockClear();

    // Another card's edit or a drag frame elsewhere: same links, same titles.
    rerender(view());
    expect(reads).not.toHaveBeenCalled();

    // Renaming a card redraws the links that touch it, and only those.
    names.c = 'Sorting, stable';
    rerender(view());
    expect(reads.mock.calls.map(([link]) => (link as IdeaLink).id).sort()).toEqual(['bc', 'ca']);
    expect(
      screen.getByRole('button', { name: 'Edit connection then' }).getAttribute('title'),
    ).toContain('Sorting, stable');
  });

  it('keeps the existing "Edit connection <label>" name for plain labelled links', () => {
    render(
      <IdeaLinkLabels
        canEdit
        selectedLink="sel"
        onSelectLink={() => {}}
        links={[
          rendered(makeLink({ id: 'l', label: 'calls' })),
          rendered(makeLink({ id: 'sel', label: 'hidden while selected' })),
        ]}
      />,
    );
    expect(screen.getByRole('button', { name: 'Edit connection calls' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /hidden while selected/ })).toBeNull();
  });

  it('hides labels and badges when showLabels is false', () => {
    render(
      <IdeaLinkLabels
        canEdit
        showLabels={false}
        selectedLink={null}
        onSelectLink={() => {}}
        links={[rendered(makeLink({ label: 'calls', weight: 0.5 }))]}
      />,
    );
    expect(document.querySelector('.idea-link-chip')).toBeNull();
    expect(document.querySelector('.idea-link-weight')).toBeNull();
  });

  it('shows × and + on hover, and runs delete / insert with the link midpoint', () => {
    vi.useFakeTimers();
    const onDeleteLink = vi.fn();
    const onInsertOnLink = vi.fn();
    const links = [rendered(makeLink({ id: 'l1' }), { x: 120, y: 40 })];
    render(
      <div>
        <IdeaLinkSvg {...svgProps} links={links} />
        <IdeaLinkLabels
          canEdit
          selectedLink={null}
          onSelectLink={() => {}}
          titleOf={titleOf}
          links={links}
          onDeleteLink={onDeleteLink}
          onInsertOnLink={onInsertOnLink}
        />
      </div>,
    );
    expect(screen.queryByRole('button', { name: /Delete connection/ })).toBeNull();

    fireEvent.pointerOver(hit('l1'));
    const label = document.querySelector('.idea-board__link-label[data-link-id="l1"]')!;
    expect(label.getAttribute('data-hovered')).toBe('true');
    const del = within(label as HTMLElement).getByRole('button', {
      name: 'Delete connection Hash map → Two Sum',
    });
    const insert = screen.getByRole('button', {
      name: 'Insert a card on connection Hash map → Two Sum',
    });

    // Moving from the line onto its button keeps the buttons up.
    fireEvent.pointerOut(hit('l1'), { relatedTarget: del });
    fireEvent.pointerOver(del);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    fireEvent.click(insert);
    expect(onInsertOnLink).toHaveBeenCalledWith('l1', { x: 120, y: 40 });
    fireEvent.click(del);
    expect(onDeleteLink).toHaveBeenCalledWith('l1');

    // Leaving for empty canvas drops them after a short grace period.
    fireEvent.pointerOut(del, { relatedTarget: document.body });
    expect(screen.getByRole('button', { name: /Delete connection/ })).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByRole('button', { name: /Delete connection/ })).toBeNull();
  });

  it('shows the buttons for the selected link, and never in read-only boards', () => {
    const props = {
      selectedLink: 'l1',
      onSelectLink: () => {},
      links: [rendered(makeLink({ id: 'l1', label: 'calls' }))],
      onDeleteLink: () => {},
      onInsertOnLink: () => {},
    };
    const { rerender } = render(<IdeaLinkLabels canEdit {...props} />);
    expect(screen.getByRole('button', { name: 'Delete connection calls' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Insert a card on connection calls' })).toBeTruthy();
    rerender(<IdeaLinkLabels canEdit={false} {...props} />);
    expect(screen.queryByRole('button', { name: /Delete connection/ })).toBeNull();
  });
});

describe('IdeaLinkToolbar', () => {
  const setup = (over: Partial<IdeaLink> = {}, canEdit = true, openProperties = true) => {
    const handlers = {
      onLabel: vi.fn(),
      onStyle: vi.fn(),
      onReverse: vi.fn(),
      onDelete: vi.fn(),
      onDone: vi.fn(),
    };
    render(
      <IdeaLinkToolbar
        link={makeLink({ label: 'calls', ...over })}
        at={{ x: 0, y: 0 }}
        canEdit={canEdit}
        {...handlers}
      />,
    );
    const tools = screen.getByRole('toolbar', { name: 'Connection tools' });
    if (canEdit && openProperties)
      fireEvent.click(within(tools).getByRole('button', { name: 'Connection properties' }));
    return { ...handlers, tools };
  };

  it('places itself once the camera rests, not on every pan frame', async () => {
    const { container } = render(
      <div className="idea-board">
        <div className="idea-board__stage">
          <div className="idea-board__world">
            <IdeaLinkToolbar
              link={makeLink()}
              at={{ x: 0, y: 0 }}
              canEdit
              onLabel={vi.fn()}
              onStyle={vi.fn()}
              onReverse={vi.fn()}
              onDelete={vi.fn()}
              onDone={vi.fn()}
            />
          </div>
        </div>
      </div>,
    );
    const world = container.querySelector<HTMLElement>('.idea-board__world')!;
    const measure = vi.spyOn(
      screen.getByRole('toolbar', { name: 'Connection tools' }),
      'getBoundingClientRect',
    );
    const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 40)));
    world.setAttribute('data-moving', '');
    world.style.transform = 'translate(4px, 4px)';
    await settle();
    world.style.transform = 'translate(8px, 8px)';
    await settle();
    expect(measure).not.toHaveBeenCalled();
    world.removeAttribute('data-moving');
    await settle();
    expect(measure).toHaveBeenCalled();
  });

  it('starts compact and exposes every property from one control', () => {
    const { tools } = setup({}, true, false);
    expect(within(tools).queryByRole('button', { name: 'Relation: Supports' })).toBeNull();
    fireEvent.click(within(tools).getByRole('button', { name: 'Connection properties' }));
    expect(within(tools).getByRole('button', { name: 'Relation: Supports' })).toBeTruthy();
  });

  it('resets route, colour, line, arrows, animation, relation and weight together', () => {
    const { onStyle, tools } = setup({ relation: 'supports', weight: 0.7 });
    fireEvent.click(within(tools).getByRole('button', { name: 'Reset connection properties' }));
    expect(onStyle).toHaveBeenCalledWith({
      path: 'bezier',
      color: 'accent',
      dash: 'solid',
      marker: 'end',
      animated: false,
      weight: null,
      relation: 'none',
    });
  });

  it('applies a relation preset in one onStyle call', () => {
    const { onStyle, tools } = setup({ relation: 'supports' });
    expect(
      within(tools)
        .getByRole('button', { name: 'Relation: Supports' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(within(tools).getByRole('button', { name: 'Relation: Blocks' }));
    expect(onStyle).toHaveBeenCalledTimes(1);
    expect(onStyle).toHaveBeenCalledWith({
      relation: 'blocks',
      color: 'rose',
      dash: 'dashed',
      marker: 'end',
      animated: false,
    });
  });

  it('edits the weight with the slider, the number field and clear', () => {
    const { onStyle, tools } = setup({ weight: 0.3 });
    const editor = within(tools).getByRole('group', { name: 'Connection weight' });
    expect(editor.dataset.tone).toBe('positive');
    const slider = within(editor).getByRole('slider', { name: 'Weight' });
    expect(slider.getAttribute('aria-valuetext')).toBe('+0.30');
    fireEvent.change(slider, { target: { value: '-0.6' } });
    expect(onStyle).toHaveBeenLastCalledWith({ weight: -0.6 });

    const field = within(editor).getByRole('spinbutton', { name: 'Weight value' });
    fireEvent.change(field, { target: { value: '0.25' } });
    expect(onStyle).toHaveBeenLastCalledWith({ weight: 0.25 });
    fireEvent.change(field, { target: { value: '7' } });
    expect(onStyle).toHaveBeenLastCalledWith({ weight: 1 });

    fireEvent.click(within(editor).getByRole('button', { name: 'Clear weight' }));
    expect(onStyle).toHaveBeenLastCalledWith({ weight: null });
  });

  it('disables clear when there is no weight', () => {
    const { tools } = setup();
    expect(
      (within(tools).getByRole('button', { name: 'Clear weight' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('handles Delete, R and Escape while focused, but not while typing a label', () => {
    const { onDelete, onReverse, onDone, tools } = setup();
    const button = within(tools).getByRole('button', { name: 'Animate flow' });
    fireEvent.keyDown(button, { key: 'r' });
    expect(onReverse).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(button, { key: 'Delete' });
    expect(onDelete).toHaveBeenCalledTimes(1);

    const input = within(tools).getByRole('textbox', { name: 'Connection label' });
    fireEvent.keyDown(input, { key: 'Backspace' });
    fireEvent.keyDown(input, { key: 'r' });
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onReverse).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onDone).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(onDone).toHaveBeenCalledTimes(2);
  });

  it('keeps the label as a draft and commits it once: Enter, blur, another action', () => {
    const { onLabel, onDone, onStyle, tools } = setup();
    const input = within(tools).getByRole('textbox', { name: 'Connection label' });
    fireEvent.change(input, { target: { value: 'call' } });
    fireEvent.change(input, { target: { value: 'calls into' } });
    expect(onLabel).not.toHaveBeenCalled();
    expect((input as HTMLInputElement).value).toBe('calls into');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onLabel).toHaveBeenCalledTimes(1);
    expect(onLabel).toHaveBeenCalledWith('calls into');
    expect(onDone).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { value: 'reads' } });
    fireEvent.blur(input);
    expect(onLabel).toHaveBeenLastCalledWith('reads');

    // Another toolbar action saves the draft first, so the label lands before the style.
    fireEvent.change(input, { target: { value: 'writes' } });
    fireEvent.click(within(tools).getByRole('button', { name: 'Animate flow' }));
    expect(onLabel).toHaveBeenLastCalledWith('writes');
    expect(vi.mocked(onLabel).mock.invocationCallOrder.at(-1)!).toBeLessThan(
      vi.mocked(onStyle).mock.invocationCallOrder.at(-1)!,
    );
    expect(onLabel).toHaveBeenCalledTimes(3);
  });

  it('drops the label draft on Escape and saves it when the toolbar closes', () => {
    const { onLabel, onDone, tools } = setup();
    const input = within(tools).getByRole('textbox', { name: 'Connection label' });
    fireEvent.change(input, { target: { value: 'scrapped' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onLabel).not.toHaveBeenCalled();
    expect((input as HTMLInputElement).value).toBe('calls');

    fireEvent.change(input, { target: { value: 'kept' } });
    cleanup();
    expect(onLabel).toHaveBeenCalledTimes(1);
    expect(onLabel).toHaveBeenCalledWith('kept');
  });

  it('leaves the Enter and Escape that end an IME composition to the IME', () => {
    const { onLabel, onDone, tools } = setup();
    const input = within(tools).getByRole('textbox', { name: 'Connection label' });
    fireEvent.change(input, { target: { value: 'よぶ' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(input, { key: 'Escape', keyCode: 229 });
    expect(onDone).not.toHaveBeenCalled();
    expect(onLabel).not.toHaveBeenCalled();
    expect((input as HTMLInputElement).value).toBe('よぶ');
  });

  it('read-only boards get neither presets nor shortcuts that edit', () => {
    const { onDelete, tools } = setup({}, false);
    expect(within(tools).queryByRole('group', { name: 'Relation' })).toBeNull();
    fireEvent.keyDown(within(tools).getByRole('button', { name: 'Done editing connection' }), {
      key: 'Delete',
    });
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('cycles route style and color directly from the compact 1-row toolbar and tags Step N chips & hover chains', () => {
    const { onStyle, tools } = setup({ path: 'bezier', color: 'accent' }, true, false);
    expect(tools.classList.contains('idea-link-toolbar--stacked')).toBe(false);

    fireEvent.click(within(tools).getByTestId('quick-cycle-link-path'));
    expect(onStyle).toHaveBeenLastCalledWith({ path: 'smoothstep' });

    fireEvent.click(within(tools).getByTestId('quick-cycle-link-color'));
    expect(onStyle).toHaveBeenLastCalledWith({ color: 'sky' });

    // Verify Step N chip tagging and 1-hop hover chain attribute
    const stepLinks = [rendered(makeLink({ id: 'step-2', label: 'Step 2', path: 'smoothstep' }))];
    render(
      <div>
        <IdeaLinkSvg {...svgProps} links={stepLinks} />
        <IdeaLinkLabels canEdit selectedLink={null} onSelectLink={() => {}} links={stepLinks} />
      </div>,
    );
    expect(group('step-2').dataset.chainLinkId).toBe('step-2');
    const stepBtn = screen.getByRole('button', { name: 'Edit connection Step 2' });
    expect(stepBtn.getAttribute('data-step-chip')).toBe('true');
  });
});
