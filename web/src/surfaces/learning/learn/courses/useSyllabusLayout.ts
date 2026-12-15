import { useState } from 'react';

const LAYOUT_KEY = 'linearbits:syllabus-layout';
type SyllabusLayout = 'cards' | 'list';

function readLayout(): SyllabusLayout {
  try {
    return globalThis.localStorage?.getItem(LAYOUT_KEY) === 'list' ? 'list' : 'cards';
  } catch {
    return 'cards';
  }
}

function writeLayout(layout: SyllabusLayout) {
  try {
    globalThis.localStorage?.setItem(LAYOUT_KEY, layout);
  } catch {
    // Storage can be refused; the choice still holds for this visit.
  }
}

export function useSyllabusLayout() {
  const [layout, setLayoutState] = useState<SyllabusLayout>(readLayout);
  const setLayout = (next: SyllabusLayout) => {
    setLayoutState(next);
    writeLayout(next);
  };

  return [layout, setLayout] as const;
}
