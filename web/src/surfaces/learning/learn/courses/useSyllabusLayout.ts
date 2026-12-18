import { useState } from 'react';

const LAYOUT_KEY = 'linearbits:syllabus-layout';
type SyllabusLayout = 'cards' | 'list';

function readLayout(): SyllabusLayout {
  try {
    return globalThis.localStorage?.getItem(LAYOUT_KEY) === 'cards' ? 'cards' : 'list';
  } catch {
    return 'list';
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
