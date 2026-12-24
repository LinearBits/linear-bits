import { useState } from 'react';
import { BoxIcon, FolderIcon } from 'lucide-react';
import {
  Accordion,
  AccordionItem,
  Btn,
  Chip,
  FilterBar,
  FilterPopover,
  LoadMoreSentinel,
  NoSearchResults,
  Pager,
  ProfileImage,
  ResourceItem,
  ResourceList,
  ShadowScrollArea,
  SortDropdown,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadSort,
  TableHeader,
  TableRow,
  TreeView,
  ariaSortFor,
  type FilterBarValue,
  type FilterProperty,
  type TableSortDirection,
  type TreeNode,
} from '@linearbits/sdk/ui';
import type { PartGroup } from './InterfacePartsKit';

interface StockRow {
  readonly item: string;
  readonly onHand: number;
}

const STOCK: readonly StockRow[] = [
  { item: 'Paper towels', onHand: 42 },
  { item: 'Dish soap', onHand: 17 },
  { item: 'Light bulbs', onHand: 8 },
];

const byItem = (a: StockRow, b: StockRow) => a.item.localeCompare(b.item);
const byOnHand = (a: StockRow, b: StockRow) => a.onHand - b.onHand;

function SortedTable() {
  const [direction, setDirection] = useState<TableSortDirection>('desc');
  const rows =
    direction === null
      ? STOCK
      : [...STOCK].sort((a, b) => (direction === 'asc' ? byOnHand(a, b) : byOnHand(b, a)));
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Item</TableHead>
          <TableHead aria-sort={ariaSortFor(direction)}>
            <TableHeadSort tabIndex={0} direction={direction} onSortChange={setDirection}>
              On hand
            </TableHeadSort>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.item}>
            <TableCell>{row.item}</TableCell>
            <TableCell className="tabular-nums">{row.onHand}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

const ORDER_PROPERTIES: readonly FilterProperty[] = [
  {
    key: 'status',
    label: 'Status',
    operators: ['=', '!='],
    options: [
      { value: 'packed', label: 'Packed' },
      { value: 'shipped', label: 'Shipped' },
    ],
  },
  { key: 'total', label: 'Total', operators: ['>', '<'], placeholder: 'An amount' },
];

function OrderFilters() {
  const [value, setValue] = useState<FilterBarValue>({
    freeform: '',
    conditions: [{ id: 'example-status', property: 'status', operator: '=', value: 'packed' }],
  });
  return (
    <FilterBar
      label="Filter example orders"
      placeholder="Filter or search orders"
      properties={ORDER_PROPERTIES}
      value={value}
      onChange={setValue}
      className="w-full"
    />
  );
}

interface StatusOption {
  readonly value: string;
  readonly label: string;
}

const STATUSES: readonly StatusOption[] = [
  { value: 'packed', label: 'Packed' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'returned', label: 'Returned' },
];

function StatusFilter() {
  const [statuses, setStatuses] = useState<readonly string[]>([]);
  return (
    <FilterPopover<StatusOption, 'value'>
      name="Status"
      options={STATUSES}
      activeOptions={statuses}
      valueKey="value"
      labelKey="label"
      onSaveFilters={setStatuses}
    />
  );
}

function SortedNames() {
  const [sort, setSort] = useState('item_asc');
  const compare = sort.startsWith('item') ? byItem : byOnHand;
  const rows = [...STOCK].sort((a, b) => (sort.endsWith('_asc') ? compare(a, b) : compare(b, a)));
  return (
    <>
      <SortDropdown
        label="Sort example stock"
        options={[
          { value: 'item', label: 'item' },
          { value: 'onHand', label: 'on hand' },
        ]}
        value={sort}
        onChange={setSort}
      />
      <p className="m-0 self-center text-[12px] text-ink3">
        {rows.map((row) => row.item).join(', ')}
      </p>
    </>
  );
}

function Pages() {
  const [page, setPage] = useState(0);
  return <Pager page={page} pageCount={4} onPageChange={setPage} label="Example pages" />;
}

const RECEIPT_TOTAL = 18;

function GrowingList() {
  const [shown, setShown] = useState(8);
  return (
    <div className="max-h-36 w-full overflow-y-auto rounded-md border border-edge bg-panel p-2">
      <ul className="m-0 grid list-none gap-1 p-0 text-sm text-ink2">
        {Array.from({ length: shown }, (_, index) => (
          <li key={index}>Receipt {1001 + index}</li>
        ))}
      </ul>
      {shown < RECEIPT_TOTAL ? (
        <LoadMoreSentinel
          loadedCount={shown}
          remaining={RECEIPT_TOTAL - shown}
          onLoadMore={() => setShown((current) => Math.min(RECEIPT_TOTAL, current + 5))}
        />
      ) : (
        <p className="mb-0 mt-2 text-center text-[12px] text-ink3">That is every receipt</p>
      )}
    </div>
  );
}

function EmptySearch() {
  const [query, setQuery] = useState('paper lanterns');
  return query === '' ? (
    <Btn size="sm" variant="ghost" onClick={() => setQuery('paper lanterns')}>
      Search for paper lanterns
    </Btn>
  ) : (
    <NoSearchResults
      searchString={query}
      onResetFilter={() => setQuery('')}
      resetLabel="Clear search"
      className="w-full"
    />
  );
}

const SHELVES: readonly TreeNode[] = [
  {
    id: 'kitchen',
    name: 'Kitchen',
    icon: <FolderIcon size={14} aria-hidden="true" />,
    children: [
      { id: 'pans', name: 'Pans', icon: <BoxIcon size={14} aria-hidden="true" /> },
      { id: 'mugs', name: 'Mugs', icon: <BoxIcon size={14} aria-hidden="true" /> },
    ],
  },
  {
    id: 'garden',
    name: 'Garden',
    icon: <FolderIcon size={14} aria-hidden="true" />,
    children: [{ id: 'pots', name: 'Pots', icon: <BoxIcon size={14} aria-hidden="true" /> }],
  },
];

function ShelfTree() {
  const [selected, setSelected] = useState<string | null>('mugs');
  return (
    <TreeView
      ariaLabel="Example categories"
      data={SHELVES}
      selectedId={selected}
      onSelect={(node) => setSelected(node.id)}
      defaultExpandedIds={['kitchen']}
      className="w-full"
    />
  );
}

function StoreList() {
  const [opened, setOpened] = useState('');
  return (
    <div className="grid w-full gap-2">
      <ResourceList aria-label="Example stores">
        <ResourceItem
          media={<BoxIcon size={16} aria-hidden="true" className="shrink-0 text-ink3" />}
          description="Open until 6 PM"
          meta="12 orders"
          onClick={() => setOpened('North store')}
        >
          North store
        </ResourceItem>
        <ResourceItem
          media={<BoxIcon size={16} aria-hidden="true" className="shrink-0 text-ink3" />}
          description="Closed today"
          actions={[
            { label: 'Rename', onClick: () => setOpened('Rename South store') },
            { label: 'Remove', destructive: true, onClick: () => setOpened('Remove South store') },
          ]}
        >
          South store
        </ResourceItem>
      </ResourceList>
      <p role="status" className="m-0 text-[12px] text-ink3">
        {opened === '' ? 'Nothing opens for real' : `You chose: ${opened}`}
      </p>
    </div>
  );
}

export const LIST_PARTS: PartGroup = {
  title: 'Lists and tables',
  parts: [
    {
      name: 'Table and TableHeadSort',
      files: ['Table'],
      rule: 'A short table whose rows you already have. For a long list with selection and hidden columns, use DataTable.',
      example: <SortedTable />,
    },
    {
      name: 'FilterBar',
      files: ['FilterBar'],
      rule: 'Search and filters in one bar, for lists people narrow by several fields. For one field, use FilterPopover.',
      example: <OrderFilters />,
    },
    {
      name: 'FilterPopover',
      files: ['FilterPopover'],
      rule: 'Filters by one field, with several values at once. The list changes on Save, not on every check.',
      example: <StatusFilter />,
    },
    {
      name: 'SortDropdown',
      files: ['SortDropdown'],
      rule: 'Sorts a list or a set of cards that has no column headings. In a table, sort from the heading.',
      example: <SortedNames />,
    },
    {
      name: 'Pager',
      files: ['Pager'],
      rule: 'Moves through a known number of pages. For a feed with no end in sight, use LoadMoreSentinel.',
      example: <Pages />,
    },
    {
      name: 'LoadMoreSentinel',
      files: ['LoadMoreSentinel'],
      rule: 'Ends a long list. It loads the next page as you scroll near it, and stays a button for keyboards.',
      example: <GrowingList />,
    },
    {
      name: 'NoSearchResults',
      files: ['NoSearchResults'],
      rule: 'A search found nothing: repeat what was searched and offer to clear it. Inside a table, use TableRowEmpty.',
      example: <EmptySearch />,
    },
    {
      name: 'ResourceList',
      files: ['ResourceList'],
      rule: 'A list of things to open, one line each. When people compare columns, use a table.',
      example: <StoreList />,
    },
    {
      name: 'TreeView',
      files: ['TreeView'],
      rule: 'Things inside other things, such as folders and categories. Arrow keys move, open and close.',
      example: <ShelfTree />,
    },
    {
      name: 'Accordion',
      files: ['Accordion'],
      rule: 'Sections people open one by one. The browser’s own find still reaches the closed ones. Set exclusive to keep one open.',
      example: (
        <Accordion exclusive className="w-full">
          <AccordionItem title="Delivery" meta="2 rates" defaultOpen>
            Standard and next day.
          </AccordionItem>
          <AccordionItem title="Returns" meta="30 days">
            Unused items, with a receipt.
          </AccordionItem>
        </Accordion>
      ),
    },
    {
      name: 'ProfileImage',
      files: ['ProfileImage'],
      rule: 'A person’s picture, or their initials when there is none. Set labelled when the name is not written beside it.',
      example: (
        <span className="inline-flex items-center gap-2 text-sm text-ink">
          <ProfileImage name="Sample Person" className="size-9 text-[12px]" />
          Sample Person
        </span>
      ),
    },
    {
      name: 'ShadowScrollArea',
      files: ['ChromePolish'],
      rule: 'A panel that scrolls on its own and shades the edge where more is hidden. Give it a height.',
      example: (
        <div className="flex h-28 w-full rounded-md border border-edge bg-panel">
          <ShadowScrollArea viewportClassName="p-3">
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 40 }, (_, index) => (
                <Chip key={index} tone="muted" icon={null}>
                  Shelf {index + 1}
                </Chip>
              ))}
            </div>
          </ShadowScrollArea>
        </div>
      ),
    },
  ],
};
