import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CodePieceOverview } from './CodePieceOverview';
import { dedentForDisplay, type CodePiece } from './code/index';

const samplePieces: CodePiece[] = [
  {
    id: 'init',
    role: 'Signature and init',
    code: '\tfunc selectionSort(a []int) {\n\t\tn := len(a)',
  },
  {
    id: 'loop',
    role: 'Outer loop',
    code: '\t\tfor i := 0; i < n-1; i++ {\n\t\t\tminIdx := i',
  },
  {
    id: 'swap',
    role: 'Swap minimum',
    code: '\t\t\ta[i], a[minIdx] = a[minIdx], a[i]\n\t\t}\n\t}',
  },
];

describe('CodePieceOverview', () => {
  it('renders every section with role caption and index', () => {
    const html = renderToStaticMarkup(<CodePieceOverview pieces={samplePieces} lang="go" />);
    expect(html).toContain('code-overview-section');
    expect(html).toContain(samplePieces[0]!.role);
    expect(html).toContain('code-overview-aside');
    expect(html).toContain('code-overview-glyph');
    expect(html.split('code-overview-section').length - 1).toBe(3);
  });

  it('shows dedented piece code for display', () => {
    const init = samplePieces[0]!;
    const html = renderToStaticMarkup(<CodePieceOverview pieces={[init]} lang="go" />);
    const dedented = dedentForDisplay(init.code);
    expect(html.replace(/<[^>]+>/g, '')).toContain(dedented.split('\n')[0]!);
    expect(dedented.split('\n')[0]).not.toMatch(/^\t/);
  });
});
