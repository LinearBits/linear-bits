import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { Loader2Icon, XIcon } from 'lucide-react';
import { cn } from '@linearbits/design/ui/cn';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { INPUT_CLS } from '@linearbits/design/ui/formControls';
import { focusRing, RADIUS_CTRL, RADIUS_SHELL } from '@linearbits/design/ui/typography';
import type { PlatformHost } from '../host';
import type { EntityField, EntityRecord } from '../module';
import { pickRecordLabel, rowsFromValue, rowsSpec } from './entityRows';

const RESULT_COUNT = 8;

function entityNoun(entity: string): string {
  return entity.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
}

export interface EntityRefPickerProps {
  readonly host: PlatformHost;
  readonly entity: string;
  readonly filter?: Readonly<Record<string, string | number | boolean>> | undefined;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly name: string;
  readonly label?: string | undefined;
  readonly required?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly placeholder?: string | undefined;
  readonly 'aria-describedby'?: string | undefined;
  readonly 'aria-invalid'?: boolean | undefined;
  readonly 'aria-required'?: boolean | undefined;
}

/**
 * Searchable combobox picking a record of `entity` via `host.entityApi(entity)`,
 * narrowed by `filter` (`EntityField.refFilter`) when declared.
 */
export function EntityRefPicker({
  host,
  entity,
  filter,
  value,
  onChange,
  name,
  label,
  required = false,
  disabled = false,
  placeholder,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  'aria-required': ariaRequired,
}: EntityRefPickerProps) {
  const accessibleName = label ?? entityNoun(entity);
  const listId = useId();
  const statusId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [options, setOptions] = useState<readonly EntityRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resolvedLabel, setResolvedLabel] = useState<string | null>(null);
  const [knownLabels, setKnownLabels] = useState<Readonly<Record<string, string>>>({});
  const knownLabelsRef = useRef<Readonly<Record<string, string>>>({});
  const failedIdsRef = useRef<Set<string>>(new Set());
  const scopeRef = useRef<{ host: PlatformHost; entity: string }>({ host, entity });
  // The query the shown options answer, and an Enter pressed before they caught up.
  const [resultsFor, setResultsFor] = useState<string | null>(null);
  const [pendingEnter, setPendingEnter] = useState(false);
  const pendingEnterRef = useRef(false);
  pendingEnterRef.current = pendingEnter;

  const labelKey = useCallback((id: string) => `${entity}:${id}`, [entity]);

  useEffect(() => {
    if (scopeRef.current.host === host && scopeRef.current.entity === entity) return;
    scopeRef.current = { host, entity };
    knownLabelsRef.current = {};
    failedIdsRef.current.clear();
    setKnownLabels({});
    setOptions([]);
    setResultsFor(null);
    setResolvedLabel(null);
  }, [entity, host]);

  const filterKey = useMemo(() => (filter ? JSON.stringify(filter) : ''), [filter]);
  const stableFilter = useMemo(
    () =>
      filterKey ? (JSON.parse(filterKey) as Record<string, string | number | boolean>) : undefined,
    [filterKey],
  );

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 120);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    return () => {
      if (blurTimer.current !== null) clearTimeout(blurTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!open || disabled) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    void host
      .entityApi(entity)
      .list({
        size: RESULT_COUNT,
        ...(query ? { q: query } : {}),
        ...(stableFilter ? { filter: stableFilter } : {}),
        signal: controller.signal,
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        setOptions(res.items);
        setResultsFor(query);
        setLoading(false);
        setKnownLabels((prev) => {
          const next = { ...prev };
          let changed = false;
          for (const item of res.items) {
            if (typeof item.id === 'string' && item.id) {
              const key = labelKey(item.id);
              const lbl = pickRecordLabel(item) || item.id;
              failedIdsRef.current.delete(key);
              if (next[key] !== lbl) {
                next[key] = lbl;
                changed = true;
              }
            }
          }
          if (changed) knownLabelsRef.current = next;
          return changed ? next : prev;
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setOptions([]);
        setResultsFor(query);
        setLoading(false);
        setLoadError(err instanceof Error ? err.message : `Could not load ${entityNoun(entity)}s`);
      });
    return () => controller.abort();
  }, [disabled, entity, host, labelKey, open, query, stableFilter]);

  useEffect(() => {
    if (!value) {
      setResolvedLabel(null);
      return;
    }
    const key = labelKey(value);
    const cached = knownLabelsRef.current[key];
    if (cached) {
      setResolvedLabel(cached);
      return;
    }
    if (failedIdsRef.current.has(key)) {
      setResolvedLabel(value);
      return;
    }
    const controller = new AbortController();
    void host
      .entityApi(entity)
      .get(value, controller.signal)
      .then((record) => {
        if (controller.signal.aborted) return;
        const lbl = pickRecordLabel(record) || value;
        failedIdsRef.current.delete(key);
        setResolvedLabel(lbl);
        setKnownLabels((prev) => {
          if (prev[key] === lbl) return prev;
          const next = { ...prev, [key]: lbl };
          knownLabelsRef.current = next;
          return next;
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        failedIdsRef.current.add(key);
        setResolvedLabel(value);
      });
    return () => controller.abort();
  }, [entity, host, labelKey, value]);

  const choose = useCallback(
    (record: EntityRecord | undefined) => {
      if (!record || typeof record.id !== 'string') return;
      const key = labelKey(record.id);
      const lbl = pickRecordLabel(record) || record.id;
      failedIdsRef.current.delete(key);
      setKnownLabels((prev) => {
        const next = { ...prev, [key]: lbl };
        knownLabelsRef.current = next;
        return next;
      });
      setResolvedLabel(lbl);
      onChange(record.id);
      setText('');
      setOpen(false);
    },
    [labelKey, onChange],
  );

  // The options answer the text typed, not a query still waiting on the debounce.
  const settled = !loading && resultsFor === text.trim();
  useEffect(() => {
    if (!pendingEnter) return;
    if (!open) {
      pendingEnterRef.current = false;
      setPendingEnter(false);
      return;
    }
    if (!settled) return;
    pendingEnterRef.current = false;
    setPendingEnter(false);
    choose(options[0]);
    if (!options[0] && document.activeElement !== inputRef.current) {
      setOpen(false);
    }
  }, [choose, open, options, pendingEnter, settled]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(options.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter' && open) {
      event.preventDefault();
      if (settled) choose(options[active] ?? options[0]);
      else {
        pendingEnterRef.current = true;
        setPendingEnter(true);
        setQuery(text.trim());
      }
    } else if (event.key === 'Escape' && open) {
      event.stopPropagation();
      pendingEnterRef.current = false;
      setPendingEnter(false);
      setOpen(false);
    }
  };

  const shown = open ? text : value ? (resolvedLabel ?? knownLabels[labelKey(value)] ?? value) : '';
  const status =
    loading && options.length === 0
      ? 'Searching…'
      : options.length === 0
        ? (loadError ?? 'No matches')
        : '';

  return (
    <div className="relative">
      <input type="hidden" name={name} value={value} />
      <input
        ref={inputRef}
        role="combobox"
        autoComplete="off"
        disabled={disabled}
        aria-label={accessibleName}
        aria-expanded={open}
        aria-controls={listId}
        aria-describedby={
          [describedBy, open && status ? statusId : null].filter(Boolean).join(' ') || undefined
        }
        aria-invalid={invalid || undefined}
        aria-required={required || ariaRequired || undefined}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
        className={cn(INPUT_CLS, value && !open && !required && !disabled && 'pe-8')}
        value={shown}
        placeholder={placeholder ?? `Search ${entityNoun(entity)}…`}
        onFocus={() => {
          if (disabled) return;
          if (blurTimer.current !== null) clearTimeout(blurTimer.current);
          setText('');
          setQuery('');
          setActive(0);
          setOpen(true);
        }}
        onBlur={() => {
          blurTimer.current = setTimeout(() => {
            if (!pendingEnterRef.current) setOpen(false);
          }, 120);
        }}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {value && !open && !required && !disabled && (
        <button
          tabIndex={0}
          type="button"
          aria-label={`Clear ${accessibleName.toLowerCase()}`}
          className={cn(
            'absolute end-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center text-ink3 hover:bg-panel2 hover:text-ink',
            RADIUS_CTRL,
            focusRing,
          )}
          onClick={() => {
            onChange('');
            setResolvedLabel(null);
            inputRef.current?.focus();
          }}
        >
          <XIcon aria-hidden="true" className="size-3.5" />
        </button>
      )}
      {open && (
        <div
          className={cn(
            'absolute z-20 mt-1 max-h-60 w-full overflow-y-auto border border-edge bg-panel px-0 py-1 text-ink shadow-lg',
            RADIUS_SHELL,
          )}
        >
          {status && (
            <p
              id={statusId}
              role="status"
              className={cn(chromeText.xs, 'flex items-center gap-2 px-3 py-2 text-ink3')}
            >
              {loading && (
                <Loader2Icon
                  aria-hidden="true"
                  className="size-3.5 animate-spin motion-reduce:animate-none"
                />
              )}
              {status}
            </p>
          )}
          <ul id={listId} role="listbox" aria-label={`${accessibleName} results`}>
            {options.map((record, index) => (
              <li
                key={String(record.id ?? index)}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={record.id === value}
                className={cn(
                  chromeText.sm,
                  'cursor-pointer px-3 py-1.5',
                  index === active ? 'bg-panel2 text-ink' : 'text-ink2 hover:bg-panel2',
                )}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(record)}
              >
                {pickRecordLabel(record)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Resolves human labels for all referenced record IDs across `records` (including
 * `ref` sub-fields inside `rows` fields) using `host.entityApi(refEntity)`.
 */
export function useSdkRefLabels(
  host: PlatformHost | null,
  fields: readonly EntityField[],
  records: readonly EntityRecord[],
): ReadonlyMap<string, string> {
  const [labels, setLabels] = useState<ReadonlyMap<string, string>>(() => new Map());
  const prevHostRef = useRef(host);

  useEffect(() => {
    if (prevHostRef.current !== host) {
      prevHostRef.current = host;
      setLabels(new Map());
    }
  }, [host]);

  const neededByEntity = useMemo(() => {
    const map = new Map<string, Set<string>>();
    const collect = (entity: string, id: unknown) => {
      if (typeof id !== 'string' || !id.trim()) return;
      let set = map.get(entity);
      if (!set) {
        set = new Set();
        map.set(entity, set);
      }
      set.add(id.trim());
    };
    for (const field of fields) {
      if (field.type === 'ref' && field.refEntity) {
        for (const rec of records) {
          collect(field.refEntity, rec[field.key]);
        }
      }
      const spec = rowsSpec(field);
      if (spec) {
        const refSubs = spec.fields.filter((sub) => sub.type === 'ref' && sub.refEntity);
        if (refSubs.length > 0) {
          for (const rec of records) {
            for (const row of rowsFromValue(field, rec[field.key])) {
              for (const sub of refSubs) {
                collect(sub.refEntity!, row[sub.key]);
              }
            }
          }
        }
      }
    }
    return [...map.entries()].map(([entity, ids]) => [entity, [...ids].sort()] as const);
  }, [fields, records]);

  const requestKey = useMemo(
    () => neededByEntity.map(([e, ids]) => `${e}:${ids.join(',')}`).join('|'),
    [neededByEntity],
  );
  const neededByEntityRef = useRef(neededByEntity);
  neededByEntityRef.current = neededByEntity;

  useEffect(() => {
    const needed = neededByEntityRef.current;
    if (!host || !requestKey || needed.length === 0) return;
    const controller = new AbortController();
    void Promise.all(
      needed.map(async ([entity, ids]) => {
        try {
          const res = await host.entityApi(entity).list({
            filter: { id: { $in: ids } },
            size: Math.max(ids.length, 1),
            signal: controller.signal,
          });
          return [entity, res.items] as const;
        } catch {
          return [entity, [] as readonly EntityRecord[]] as const;
        }
      }),
    ).then((groups) => {
      if (controller.signal.aborted) return;
      setLabels((prev) => {
        let changed = false;
        const next = new Map(prev);
        for (const [entity, items] of groups) {
          for (const item of items) {
            if (typeof item.id === 'string' && item.id) {
              const key = `${entity}:${item.id}`;
              const lbl = pickRecordLabel(item) || item.id;
              if (next.get(key) !== lbl) {
                next.set(key, lbl);
                changed = true;
              }
            }
          }
        }
        return changed ? next : prev;
      });
    });
    return () => controller.abort();
  }, [host, requestKey]);

  return labels;
}
