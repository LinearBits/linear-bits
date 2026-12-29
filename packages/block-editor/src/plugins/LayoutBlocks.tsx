/**
 * Layout Block Components
 * Columns, Tabs, Accordion blocks for structural layouts
 */

import { useState } from 'react';
import { ChevronDownIcon, ChevronRightIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import type { BlockComponentProps } from '../types';

/**
 * Columns Block for multi-column layouts
 */
export const ColumnsBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const storedColumns = Math.round(Number(block.props?.columns));
  const columns = storedColumns >= 1 ? Math.min(6, storedColumns) : 2;
  const columnContent = Array.isArray(block.props?.content)
    ? (block.props.content as string[])
    : [];

  const updateColumn = (index: number, value: string) => {
    const newContent = [...columnContent];
    newContent[index] = value;
    onUpdate({ props: { ...block.props, content: newContent } });
  };

  return (
    <div className="my-3" contentEditable={false}>
      <div className="flex items-center gap-2 mb-2">
        <button
          tabIndex={0}
          onClick={() => {
            const newCols = Math.max(1, columns - 1);
            // The hidden column's text stays with the block, so adding it back restores it.
            onUpdate({ props: { ...block.props, columns: newCols } });
          }}
          className="w-6 h-6 text-xs font-bold bg-slate-100 dark:bg-slate-800 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 transition-all disabled:opacity-30"
          disabled={columns <= 1}
          type="button"
          aria-label="Remove column"
        >
          −
        </button>
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
          {columns} {columns === 1 ? 'column' : 'columns'}
        </span>
        <button
          tabIndex={0}
          onClick={() => {
            const newCols = Math.min(6, columns + 1);
            onUpdate({ props: { ...block.props, columns: newCols } });
          }}
          className="w-6 h-6 text-xs font-bold bg-slate-100 dark:bg-slate-800 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 transition-all disabled:opacity-30"
          disabled={columns >= 6}
          type="button"
          aria-label="Add column"
        >
          +
        </button>
      </div>
      <div
        className={`grid gap-3`}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {Array(columns)
          .fill(null)
          .map((_, i) => (
            <div
              key={i}
              className="p-3 bg-slate-50 dark:bg-slate-800/30 rounded-xl border border-slate-200/50 dark:border-slate-700/50 min-h-[80px] shadow-sm"
            >
              <textarea
                className="w-full bg-transparent border-none text-sm focus:ring-0 resize-none min-h-[60px] placeholder:text-slate-300 dark:placeholder:text-slate-600 text-slate-700 dark:text-slate-300"
                value={columnContent[i] || ''}
                onChange={(e) => updateColumn(i, e.target.value)}
                placeholder={`Column ${i + 1}...`}
              />
            </div>
          ))}
      </div>
    </div>
  );
};

/**
 * Tabs Block for tabbed content
 */
interface Tab {
  title: string;
  content: string;
}

export const TabsBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const [selectedTab, setActiveTab] = useState(0);
  const tabs = (block.props?.tabs as Tab[]) || [
    { title: 'Tab 1', content: '' },
    { title: 'Tab 2', content: '' },
  ];
  // A peer's edit or an undo can take away the tab that was open here.
  const activeTab = Math.min(selectedTab, Math.max(0, tabs.length - 1));

  const updateTab = (index: number, field: string, value: string) => {
    const newTabs = [...tabs];
    const current = newTabs[index];
    if (!current) return;
    newTabs[index] = { ...current, [field]: value };
    onUpdate({ props: { ...block.props, tabs: newTabs } });
  };

  const addTab = () => {
    onUpdate({
      props: { ...block.props, tabs: [...tabs, { title: `Tab ${tabs.length + 1}`, content: '' }] },
    });
  };

  const removeTab = (index: number) => {
    if (tabs.length <= 1) return;
    const newTabs = tabs.filter((_: Tab, i: number) => i !== index);
    onUpdate({ props: { ...block.props, tabs: newTabs } });
    // Keep the same tab selected when an earlier one is removed.
    setActiveTab((prev) => Math.min(index < prev ? prev - 1 : prev, newTabs.length - 1));
  };

  return (
    <div
      className="my-3 rounded-xl border border-slate-200/50 dark:border-slate-700/50 overflow-hidden shadow-md"
      contentEditable={false}
    >
      <div className="flex items-center gap-1 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/50 dark:border-slate-700/50 p-1">
        {tabs.map((tab: Tab, i: number) => (
          <div key={i} className="flex items-center group">
            {/* A field inside a <button> takes no clicks or focus in Firefox. */}
            <div
              onClick={() => setActiveTab(i)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                activeTab === i
                  ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-700/80'
              }`}
            >
              <input
                aria-label={`Tab ${i + 1} title`}
                aria-current={activeTab === i ? 'true' : undefined}
                className="bg-transparent border-none text-xs font-semibold focus:ring-0 w-16 text-center placeholder:text-slate-300 dark:placeholder:text-slate-600"
                value={(tab.title as string) || ''}
                onChange={(e) => updateTab(i, 'title', e.target.value)}
                onFocus={() => setActiveTab(i)}
                placeholder="Tab"
              />
            </div>
            {tabs.length > 1 && (
              <button
                tabIndex={0}
                type="button"
                aria-label={`Remove tab ${i + 1}`}
                onClick={() => removeTab(i)}
                className="p-1 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all"
              >
                <Trash2Icon className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
        <button
          tabIndex={0}
          type="button"
          aria-label="Add tab"
          onClick={addTab}
          className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-md transition-all"
        >
          <PlusIcon className="w-4 h-4" />
        </button>
      </div>
      <div className="p-4 bg-white dark:bg-slate-900/50">
        <textarea
          className="w-full bg-transparent border-none text-sm focus:ring-0 resize-none min-h-[80px] placeholder:text-slate-300 dark:placeholder:text-slate-600 text-slate-700 dark:text-slate-300"
          value={(tabs[activeTab]?.content as string) || ''}
          aria-label={`${tabs[activeTab]?.title || `Tab ${activeTab + 1}`} content`}
          onChange={(e) => updateTab(activeTab, 'content', e.target.value)}
          placeholder="Tab content..."
        />
      </div>
    </div>
  );
};

/**
 * Accordion Block for collapsible sections
 */
export const AccordionBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const [openItems, setOpenItems] = useState([0]);
  interface AccordionItem {
    title: string;
    content: string;
  }
  const items = (block.props?.items as AccordionItem[]) || [{ title: 'Section 1', content: '' }];

  const toggleItem = (index: number) => {
    setOpenItems((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index],
    );
  };

  const updateItem = (index: number, field: string, value: string) => {
    const newItems = [...items];
    const current = newItems[index];
    if (!current) return;
    newItems[index] = { ...current, [field]: value };
    onUpdate({ props: { ...block.props, items: newItems } });
  };

  const addItem = () => {
    onUpdate({
      props: {
        ...block.props,
        items: [...items, { title: `Section ${items.length + 1}`, content: '' }],
      },
    });
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) return;
    onUpdate({
      props: { ...block.props, items: items.filter((_: AccordionItem, i: number) => i !== index) },
    });
    // Open state is index-keyed: drop the removed section and shift later ones down.
    setOpenItems((prev) => prev.filter((i) => i !== index).map((i) => (i > index ? i - 1 : i)));
  };

  return (
    <div className="my-3 space-y-2" contentEditable={false}>
      {items.map((item: AccordionItem, i: number) => (
        <div
          key={i}
          className="rounded-xl border border-slate-200/50 dark:border-slate-700/50 overflow-hidden shadow-sm"
        >
          <div
            className="flex items-center gap-2 px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 cursor-pointer group hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-all"
            onClick={() => toggleItem(i)}
          >
            <button
              tabIndex={0}
              type="button"
              aria-expanded={openItems.includes(i)}
              aria-label={`${openItems.includes(i) ? 'Collapse' : 'Expand'} section ${i + 1}`}
              className="shrink-0 rounded"
              onClick={(e) => {
                e.stopPropagation();
                toggleItem(i);
              }}
            >
              {openItems.includes(i) ? (
                <ChevronDownIcon className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              ) : (
                <ChevronRightIcon className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              )}
            </button>
            <input
              className="flex-1 bg-transparent border-none text-sm font-semibold focus:ring-0 text-slate-800 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-600"
              value={(item.title as string) || ''}
              onChange={(e) => updateItem(i, 'title', e.target.value)}
              onClick={(e) => e.stopPropagation()}
              placeholder="Section title..."
            />
            {items.length > 1 && (
              <button
                tabIndex={0}
                type="button"
                aria-label={`Remove section ${i + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  removeItem(i);
                }}
                className="p-1 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all"
              >
                <Trash2Icon className="w-3 h-3" />
              </button>
            )}
          </div>
          {openItems.includes(i) && (
            <div className="p-4 border-t border-slate-200/50 dark:border-slate-700/50 bg-white dark:bg-slate-900/50">
              <textarea
                className="w-full bg-transparent border-none text-sm focus:ring-0 resize-none min-h-[60px] placeholder:text-slate-300 dark:placeholder:text-slate-600 text-slate-700 dark:text-slate-300"
                value={(item.content as string) ?? ''}
                onChange={(e) => updateItem(i, 'content', e.target.value)}
                placeholder="Content..."
              />
            </div>
          )}
        </div>
      ))}
      <button
        tabIndex={0}
        onClick={addItem}
        className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 w-full transition-all"
      >
        <PlusIcon className="w-4 h-4" />
        Add Section
      </button>
    </div>
  );
};
