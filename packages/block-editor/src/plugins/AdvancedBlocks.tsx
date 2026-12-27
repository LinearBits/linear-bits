// @ts-nocheck
/**
 * Advanced Block Components
 * Kanban, Database, AvatarGroup blocks
 */

import React from 'react';
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';
import type { Block } from '../types';
import { generateBlockId } from '../utils';

// ── Kanban types ─────────────────────────────────────────────────────────────
interface KanbanColumn {
  id: string;
  title: string;
  cards: Array<{ id: string; title: string }>;
}

interface KanbanBlockProps {
  block: Block;
  onUpdate: (updates: Partial<Block>) => void;
}

/**
 * Kanban Block
 */
export const KanbanBlock = ({ block, onUpdate }: KanbanBlockProps) => {
  const columns: KanbanColumn[] = (block.props?.columns as KanbanColumn[] | undefined) ?? [
    { id: '1', title: 'To Do', cards: [] },
    { id: '2', title: 'In Progress', cards: [] },
    { id: '3', title: 'Done', cards: [] },
  ];

  // Copy every level that changes: the parent keeps the previous objects to
  // detect edits, so mutating a shared column or card in place hides the edit.
  const patchColumn = (
    columnIndex: number,
    patch: (column: KanbanColumn) => KanbanColumn,
  ): KanbanColumn[] => columns.map((column, i) => (i === columnIndex ? patch(column) : column));

  const addCard = (columnIndex: number) => {
    const newColumns = patchColumn(columnIndex, (column) => ({
      ...column,
      cards: [...column.cards, { id: generateBlockId(), title: 'New Card' }],
    }));
    onUpdate({ props: { ...(block.props ?? {}), columns: newColumns } });
  };

  const updateCard = (columnIndex: number, cardIndex: number, title: string) => {
    const newColumns = patchColumn(columnIndex, (column) => ({
      ...column,
      cards: column.cards.map((card, i) => (i === cardIndex ? { ...card, title } : card)),
    }));
    onUpdate({ props: { ...(block.props ?? {}), columns: newColumns } });
  };

  const removeCard = (columnIndex: number, cardIndex: number) => {
    const newColumns = patchColumn(columnIndex, (column) => ({
      ...column,
      cards: column.cards.filter((_, i) => i !== cardIndex),
    }));
    onUpdate({ props: { ...(block.props ?? {}), columns: newColumns } });
  };

  const moveCard = (from: number, cardIndex: number, to: number) => {
    const card = columns[from]?.cards[cardIndex];
    if (!card || !columns[to]) return;
    const newColumns = columns.map((column, i) => {
      if (i === from) return { ...column, cards: column.cards.filter((_, c) => c !== cardIndex) };
      return i === to ? { ...column, cards: [...column.cards, card] } : column;
    });
    onUpdate({ props: { ...(block.props ?? {}), columns: newColumns } });
  };

  const updateColumnTitle = (columnIndex: number, title: string) => {
    const newColumns = patchColumn(columnIndex, (column) => ({ ...column, title }));
    onUpdate({ props: { ...(block.props ?? {}), columns: newColumns } });
  };

  const addColumn = () => {
    onUpdate({
      props: {
        ...(block.props ?? {}),
        columns: [...columns, { id: generateBlockId(), title: 'New Column', cards: [] }],
      },
    });
  };

  const removeColumn = (columnIndex: number) => {
    if (columns.length <= 1) return;
    onUpdate({
      props: {
        ...(block.props ?? {}),
        columns: columns.filter((_: KanbanColumn, i: number) => i !== columnIndex),
      },
    });
  };

  return (
    <div className="my-3 overflow-x-auto" contentEditable={false}>
      <div className="flex gap-3 min-w-max pb-3">
        {columns.map((column: KanbanColumn, ci: number) => (
          <div
            key={column.id}
            className="w-72 bg-slate-50/80 dark:bg-slate-800/50 rounded-lg p-3.5 shrink-0 border border-slate-200/50 dark:border-slate-700/50 shadow-sm"
          >
            <div className="flex items-center justify-between mb-3 group">
              <input
                className="text-sm font-bold bg-transparent border-none focus:ring-0 text-slate-800 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-600 flex-1"
                value={column.title}
                onChange={(e) => updateColumnTitle(ci, e.target.value)}
                placeholder="Column..."
              />
              {columns.length > 1 && (
                <button
                  tabIndex={0}
                  type="button"
                  aria-label={`Remove column ${column.title || ci + 1}`}
                  onClick={() => removeColumn(ci)}
                  className="p-1 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all"
                >
                  <Trash2Icon className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="space-y-2.5">
              {column.cards.map((card: { id: string; title: string }, cardi: number) => (
                <div
                  key={card.id}
                  className="bg-white dark:bg-slate-900/60 rounded-lg p-3 shadow-md border border-slate-200/50 dark:border-slate-700/50 group hover:shadow-lg hover:border-blue-200 dark:hover:border-blue-800 transition-all"
                >
                  <div className="flex items-start gap-2">
                    <input
                      className="flex-1 text-sm font-medium bg-transparent border-none focus:ring-0 text-slate-800 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-600"
                      value={card.title}
                      onChange={(e) => updateCard(ci, cardi, e.target.value)}
                      placeholder="Card..."
                    />
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label={`Move card ${card.title || cardi + 1} to the previous column`}
                      disabled={ci === 0}
                      onClick={() => moveCard(ci, cardi, ci - 1)}
                      className="p-1 text-slate-400 hover:text-blue-600 disabled:opacity-30 disabled:hover:text-slate-400"
                    >
                      <ChevronLeftIcon className="w-3 h-3" />
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label={`Move card ${card.title || cardi + 1} to the next column`}
                      disabled={ci === columns.length - 1}
                      onClick={() => moveCard(ci, cardi, ci + 1)}
                      className="p-1 text-slate-400 hover:text-blue-600 disabled:opacity-30 disabled:hover:text-slate-400"
                    >
                      <ChevronRightIcon className="w-3 h-3" />
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label={`Remove card ${card.title || cardi + 1}`}
                      onClick={() => removeCard(ci, cardi)}
                      className="p-1 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all"
                    >
                      <Trash2Icon className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <button
              tabIndex={0}
              onClick={() => addCard(ci)}
              className="w-full mt-3 p-2.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-700/80 rounded-xl flex items-center justify-center gap-1.5 transition-all"
            >
              <PlusIcon className="w-4 h-4" />
              Add Card
            </button>
          </div>
        ))}
        <button
          tabIndex={0}
          onClick={addColumn}
          className="w-72 h-40 bg-slate-50/50 dark:bg-slate-800/30 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center gap-2.5 text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 hover:border-blue-400 dark:hover:border-blue-600 transition-all shrink-0 shadow-sm"
        >
          <PlusIcon className="w-5 h-5" />
          <span className="text-sm font-semibold">Add Column</span>
        </button>
      </div>
    </div>
  );
};

// ── Database types ───────────────────────────────────────────────────────────
interface DatabaseColumn {
  id: string;
  name: string;
  type: string;
}

interface DatabaseRow {
  id: string;
  values: Record<string, string>;
}

interface DatabaseBlockProps {
  block: Block;
  onUpdate: (updates: Partial<Block>) => void;
}

/**
 * Database Block
 */
export const DatabaseBlock = ({ block, onUpdate }: DatabaseBlockProps) => {
  const rawColumns = block.props?.columns as DatabaseColumn[] | undefined;
  const columns: DatabaseColumn[] =
    Array.isArray(rawColumns) && rawColumns.length > 0
      ? rawColumns
      : [
          { id: '1', name: 'Name', type: 'text' },
          { id: '2', name: 'Status', type: 'select' },
          { id: '3', name: 'Date', type: 'date' },
        ];
  const rawRows = block.props?.rows as DatabaseRow[] | undefined;
  const rows: DatabaseRow[] =
    Array.isArray(rawRows) && rawRows.length > 0 ? rawRows : [{ id: '1', values: {} }];

  const addColumn = () => {
    onUpdate({
      props: {
        ...(block.props ?? {}),
        columns: [...columns, { id: generateBlockId(), name: 'New Column', type: 'text' }],
      },
    });
  };

  const removeColumn = (index: number) => {
    if (columns.length <= 1 || !columns[index]) return;
    const colId = columns[index].id;
    const newRows = rows.map((row: DatabaseRow) => {
      const newValues = { ...(row.values ?? {}) };
      delete newValues[colId];
      return { ...row, values: newValues };
    });
    onUpdate({
      props: {
        ...(block.props ?? {}),
        columns: columns.filter((_: DatabaseColumn, i: number) => i !== index),
        rows: newRows,
      },
    });
  };

  const updateColumnName = (index: number, name: string) => {
    const newColumns = columns.map((column: DatabaseColumn, i: number) =>
      i === index ? { ...column, name } : column,
    );
    onUpdate({ props: { ...(block.props ?? {}), columns: newColumns } });
  };

  const addRow = () => {
    onUpdate({
      props: {
        ...(block.props ?? {}),
        rows: [...rows, { id: generateBlockId(), values: {} }],
      },
    });
  };

  const removeRow = (index: number) => {
    if (rows.length <= 1) return;
    onUpdate({
      props: {
        ...(block.props ?? {}),
        rows: rows.filter((_: DatabaseRow, i: number) => i !== index),
      },
    });
  };

  const updateCell = (rowIndex: number, columnId: string, value: string) => {
    const newRows = rows.map((row: DatabaseRow, i: number) =>
      i === rowIndex ? { ...row, values: { ...(row.values ?? {}), [columnId]: value } } : row,
    );
    onUpdate({ props: { ...(block.props ?? {}), rows: newRows } });
  };

  return (
    <div
      className="my-3 overflow-x-auto rounded-xl border border-slate-200/50 dark:border-slate-700/50 shadow-md"
      contentEditable={false}
    >
      <Table className="w-full border-collapse min-w-max bg-white dark:bg-slate-900/50">
        <TableHeader>
          <TableRow className="bg-slate-100/80 dark:bg-slate-800/80">
            {columns.map((col: DatabaseColumn, i: number) => (
              <TableHead
                key={col.id}
                className="p-3 border-b border-r border-slate-200/50 dark:border-slate-700/50 last:border-r-0"
              >
                <div className="flex items-center gap-2 group">
                  <input
                    className="text-sm font-bold bg-transparent border-none focus:ring-0 text-slate-800 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-600"
                    value={col.name}
                    onChange={(e) => updateColumnName(i, e.target.value)}
                    placeholder="Column..."
                  />
                  {columns.length > 1 && (
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label={`Remove column ${col.name || i + 1}`}
                      onClick={() => removeColumn(i)}
                      className="p-0.5 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all"
                    >
                      <Trash2Icon className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </TableHead>
            ))}
            <TableHead className="p-3 border-b border-slate-200/50 dark:border-slate-700/50 w-10">
              <button
                tabIndex={0}
                type="button"
                aria-label="Add column"
                onClick={addColumn}
                className="p-1 text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-all"
              >
                <PlusIcon className="w-4 h-4" />
              </button>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row: DatabaseRow, ri: number) => (
            <TableRow
              key={row.id}
              className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 border-b border-slate-200/50 dark:border-slate-700/50 last:border-0 group transition-colors"
            >
              {columns.map((col: DatabaseColumn) => (
                <TableCell
                  key={col.id}
                  className="p-3 border-r border-slate-200/50 dark:border-slate-700/50 last:border-0"
                >
                  <input
                    type={col.type === 'date' ? 'date' : 'text'}
                    className="w-full text-sm bg-transparent border-none focus:ring-0 placeholder:text-slate-300 dark:placeholder:text-slate-600 text-slate-700 dark:text-slate-300"
                    value={(row.values?.[col.id] as string) || ''}
                    onChange={(e) => updateCell(ri, col.id, e.target.value)}
                    placeholder="—"
                  />
                </TableCell>
              ))}
              <TableCell className="p-3 border-r border-slate-200/50 dark:border-slate-700/50 w-10">
                {rows.length > 1 && (
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Remove row ${ri + 1}`}
                    onClick={() => removeRow(ri)}
                    className="p-1 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all"
                  >
                    <Trash2Icon className="w-3 h-3" />
                  </button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <button
        tabIndex={0}
        onClick={addRow}
        className="w-full p-2.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-center gap-1.5 transition-all border-t border-slate-200/50 dark:border-slate-700/50"
      >
        <PlusIcon className="w-4 h-4" />
        Add Row
      </button>
    </div>
  );
};

// ── Avatar types ────────────────────────────────────────────────────────────
interface AvatarItem {
  id: string;
  name: string;
  color: string;
}

interface AvatarGroupBlockProps {
  block: Block;
  onUpdate: (updates: Partial<Block>) => void;
}

/**
 * Avatar Group Block
 */
export const AvatarGroupBlock = ({ block, onUpdate }: AvatarGroupBlockProps) => {
  const avatars: AvatarItem[] = (block.props?.avatars as AvatarItem[] | undefined) ?? [];
  const maxDisplay = (block.props?.maxDisplay as number | undefined) ?? 5;

  const getRandomColor = (): string => {
    const colors = [
      'bg-blue-500',
      'bg-green-500',
      'bg-purple-500',
      'bg-pink-500',
      'bg-orange-500',
      'bg-teal-500',
    ];
    return colors[Math.floor(Math.random() * colors.length)];
  };

  const addAvatar = () => {
    onUpdate({
      props: {
        ...(block.props ?? {}),
        avatars: [...avatars, { id: generateBlockId(), name: 'User', color: getRandomColor() }],
      },
    });
  };

  const removeAvatar = (index: number): void => {
    onUpdate({
      props: {
        ...(block.props ?? {}),
        avatars: avatars.filter((_: AvatarItem, i: number) => i !== index),
      },
    });
  };

  const updateAvatar = (index: number, name: string): void => {
    const newAvatars = avatars.map((avatar: AvatarItem, i: number) =>
      i === index ? { ...avatar, name } : avatar,
    );
    onUpdate({ props: { ...block.props, avatars: newAvatars } });
  };

  const getInitials = (name: string): string => {
    return name
      .split(' ')
      .map((n: string) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const displayedAvatars = avatars.slice(0, maxDisplay);
  const remainingCount = Math.max(0, avatars.length - maxDisplay);

  return (
    <div className="my-3" contentEditable={false}>
      <div className="flex items-center -space-x-2 mb-3">
        {displayedAvatars.map((avatar: AvatarItem, i: number) => (
          <div
            key={avatar.id}
            className={`relative w-11 h-11 rounded-full ${avatar.color} text-white flex items-center justify-center text-sm font-bold ring-2 ring-white dark:ring-slate-900 group cursor-pointer shadow-md hover:scale-105 transition-transform`}
            title={avatar.name}
          >
            {getInitials(avatar.name)}
            <button
              tabIndex={0}
              type="button"
              aria-label={`Remove ${avatar.name}`}
              onClick={() => removeAvatar(i)}
              className="absolute -top-2 -end-2 w-4 h-4 bg-red-500 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all shadow-sm"
            >
              <Trash2Icon className="w-2 h-2 text-white" />
            </button>
          </div>
        ))}
        {remainingCount > 0 && (
          <div className="w-11 h-11 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400 flex items-center justify-center text-sm font-bold ring-2 ring-white dark:ring-slate-900 shadow-md">
            +{remainingCount}
          </div>
        )}
        <button
          tabIndex={0}
          type="button"
          aria-label="Add avatar"
          onClick={addAvatar}
          className="w-11 h-11 rounded-full border-2 border-dashed border-slate-300 dark:border-slate-600 text-slate-400 flex items-center justify-center hover:border-blue-400 dark:hover:border-blue-600 hover:text-blue-500 dark:hover:text-blue-400 transition-all ms-2 hover:scale-105"
        >
          <PlusIcon className="w-5 h-5" />
        </button>
      </div>
      {avatars.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 p-2 bg-slate-50 dark:bg-slate-800/30 rounded-xl border border-slate-200/50 dark:border-slate-700/50">
          {avatars.map((avatar: AvatarItem, i: number) => (
            <div
              key={avatar.id}
              className="flex items-center gap-1.5 bg-white dark:bg-slate-900/50 rounded-lg px-2.5 py-1.5 border border-slate-200/50 dark:border-slate-700/50 shadow-sm"
            >
              <div
                className={`w-5 h-5 rounded-full ${avatar.color} text-white flex items-center justify-center text-[9px] font-bold`}
              >
                {getInitials(avatar.name)}
              </div>
              <input
                className="text-xs font-medium bg-transparent border-none focus:ring-0 w-24 placeholder:text-slate-300 dark:placeholder:text-slate-600 text-slate-700 dark:text-slate-300"
                value={avatar.name}
                onChange={(e) => updateAvatar(i, e.target.value)}
                placeholder="Name..."
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
