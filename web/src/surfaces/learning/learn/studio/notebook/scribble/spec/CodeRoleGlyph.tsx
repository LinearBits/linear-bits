import type { CodeRole } from './scribbleSpec';

/*
 * One small line drawing per code role (what a line does). Type-along line
 * notes, the line explainer and the doodle code scene draw these beside a
 * line; colour comes from `currentColor`, so the host picks the ink.
 */

const PATHS: Record<CodeRole, string> = {
  setup: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  guard: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4',
  loop: 'M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4',
  branch: 'M12 21v-7M12 14L6 6M12 14l6-8M4 8l2-2 2 2M16 6l2-2 2 2',
  lookup: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5L20 20',
  store: 'M4 13v6h16v-6M12 3v11M8 10l4 4 4-4',
  update: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  move: 'M3 9h14M13 5l4 4-4 4M21 15H7M11 11l-4 4 4 4',
  compare: 'M12 4v16M5 20h14M4 9l3-5 3 5a3 3 0 0 1-6 0zM14 9l3-5 3 5a3 3 0 0 1-6 0zM7 4h10',
  sort: 'M5 20v-4M10 20v-8M15 20v-12M20 20V4',
  recurse: 'M12 12a2 2 0 1 0 2 2 4 4 0 1 0-4 4 6 6 0 1 0 6-6M20 4l-4 4M20 4v3M20 4h-3',
  push: 'M5 14h14v6H5zM5 14l1-3h12l1 3M12 2v7M9 6l3 3 3-3',
  pop: 'M5 14h14v6H5zM5 14l1-3h12l1 3M12 9V2M9 5l3-3 3 3',
  result: 'M20 5v6a3 3 0 0 1-3 3H5M9 10l-4 4 4 4',
};

export const CODE_ROLE_LABEL: Record<CodeRole, string> = {
  setup: 'Set up',
  guard: 'Edge case',
  loop: 'Loop',
  branch: 'Decide',
  lookup: 'Look up',
  store: 'Remember',
  update: 'Update',
  move: 'Move',
  compare: 'Compare',
  sort: 'Sort',
  recurse: 'Recurse',
  push: 'Push',
  pop: 'Pop',
  result: 'Answer',
};

export function CodeRoleGlyph({ role, className }: { role: CodeRole; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      data-code-role={role}
      aria-hidden="true"
    >
      <path d={PATHS[role]} />
    </svg>
  );
}
