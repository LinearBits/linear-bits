/**
 * Interactive Block Components
 * Buttons, Ratings, Steps, Timeline, Toggle, Progress, Math
 */

import { StarIcon, CheckCircleIcon, ClockIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import type { BlockComponentProps } from '../types';
import { toLinkUrl } from '../local';

/**
 * Button Block
 */
export const ButtonBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const styles: Record<string, string> = {
    primary: 'bg-blue-600 hover:bg-blue-700 text-white',
    secondary:
      'bg-slate-200 hover:bg-slate-300 text-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 dark:text-white',
    outline: 'border-2 border-blue-600 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20',
    ghost: 'text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20',
  };

  const sizes: Record<string, string> = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
  };

  const style = (block.props?.style as string) || 'primary';
  const size = (block.props?.size as string) || 'md';
  const href = typeof block.props?.href === 'string' ? toLinkUrl(block.props.href) : null;

  return (
    <div className="my-3 flex items-center gap-2 flex-wrap" contentEditable={false}>
      {/* The preview is not a <button>: a field inside one takes no clicks in Firefox. */}
      <div
        className={`rounded-lg font-semibold transition-all shadow-md hover:shadow-lg ${styles[style]} ${sizes[size]}`}
      >
        <input
          aria-label="Button label"
          className="bg-transparent border-none focus:ring-0 text-center min-w-[80px] placeholder:text-current placeholder:opacity-50"
          value={typeof block.props?.label === 'string' ? block.props.label : ''}
          onChange={(e) => onUpdate({ props: { ...block.props, label: e.target.value } })}
          placeholder="Button"
        />
      </div>
      <input
        aria-label="Button link"
        type="url"
        className="w-48 bg-transparent border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-xs text-slate-600 dark:text-slate-400 focus:ring-0 placeholder:text-slate-400"
        value={typeof block.props?.href === 'string' ? block.props.href : ''}
        onChange={(e) => onUpdate({ props: { ...block.props, href: e.target.value } })}
        placeholder="https://..."
      />
      {href && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
        >
          Open link
        </a>
      )}
      <div className="flex items-center gap-1 text-xs">
        {Object.keys(styles).map((s) => (
          <button
            tabIndex={0}
            key={s}
            aria-pressed={style === s}
            onClick={() => onUpdate({ props: { ...block.props, style: s } })}
            className={`px-2.5 py-1 rounded-md capitalize font-medium transition-all ${
              style === s
                ? 'bg-blue-500 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
};

/**
 * Rating Block
 */
export const RatingBlock = ({ block, onUpdate }: BlockComponentProps) => {
  // Stored props may come from a peer or an import: `Array(-1)` or `Array(2.5)` throws.
  const storedMax = Number(block.props?.maxRating);
  const maxRating = storedMax >= 1 ? Math.min(10, Math.round(storedMax)) : 5;
  const rating = Math.min(maxRating, Math.max(0, Number(block.props?.rating) || 0));

  return (
    <div className="my-3 flex items-center gap-1" contentEditable={false}>
      {Array(maxRating)
        .fill(null)
        .map((_, i) => (
          <button
            tabIndex={0}
            key={i}
            type="button"
            aria-label={`Rate ${i + 1} of ${maxRating}${rating === i + 1 ? ', press to clear' : ''}`}
            aria-pressed={i < rating}
            onClick={() =>
              onUpdate({ props: { ...block.props, rating: rating === i + 1 ? 0 : i + 1 } })
            }
            className="p-0.5 hover:scale-110 transition-all active:scale-95"
          >
            <StarIcon
              className={`w-7 h-7 transition-all ${
                i < rating
                  ? 'text-yellow-400 fill-yellow-400 drop-shadow-sm'
                  : 'text-slate-300 dark:text-slate-600 hover:text-yellow-300 dark:hover:text-yellow-700'
              }`}
            />
          </button>
        ))}
      <span className="ms-2 text-sm font-semibold text-slate-600 dark:text-slate-400">
        {rating}/{maxRating}
      </span>
    </div>
  );
};

/**
 * Steps Block
 */
export const StepsBlock = ({ block, onUpdate }: BlockComponentProps) => {
  interface Step {
    id?: string;
    title: string;
    description: string;
  }
  const steps = (block.props?.steps as Step[]) || [
    { title: 'Step 1', description: '' },
    { title: 'Step 2', description: '' },
    { title: 'Step 3', description: '' },
  ];
  const currentStep = (block.props?.currentStep as number) || 0;

  const updateStep = (index: number, field: string, value: string) => {
    const newSteps = [...steps];
    const current = newSteps[index];
    if (!current) return;
    newSteps[index] = { ...current, [field]: value };
    onUpdate({ props: { ...block.props, steps: newSteps } });
  };

  const addStep = () => {
    onUpdate({
      props: {
        ...block.props,
        steps: [...steps, { title: `Step ${steps.length + 1}`, description: '' }],
      },
    });
  };

  const removeStep = (index: number) => {
    if (steps.length <= 1) return;
    const nextSteps = steps.filter((_: Step, i: number) => i !== index);
    // Keep the active step pointing at the same step, and inside the shortened list.
    const shifted = index < currentStep ? currentStep - 1 : currentStep;
    onUpdate({
      props: {
        ...block.props,
        steps: nextSteps,
        currentStep: Math.min(shifted, nextSteps.length - 1),
      },
    });
  };

  return (
    <div className="my-3" contentEditable={false}>
      <div className="relative">
        {steps.map((step, i) => (
          <div key={(step?.id as string) ?? `step-${i}`} className="flex gap-4 group">
            <div className="flex flex-col items-center">
              <button
                tabIndex={0}
                type="button"
                aria-label={`Go to step ${i + 1}`}
                aria-current={i === currentStep ? 'step' : undefined}
                onClick={() => onUpdate({ props: { ...block.props, currentStep: i } })}
                className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm transition-all shadow-md ${
                  i <= currentStep
                    ? 'bg-gradient-to-br from-blue-500 to-blue-600 text-white scale-105'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:scale-105'
                }`}
              >
                {i < currentStep ? <CheckCircleIcon className="w-5 h-5" /> : i + 1}
              </button>
              {i < steps.length - 1 && (
                <div
                  className={`w-0.5 h-16 my-1.5 rounded-full transition-all ${i < currentStep ? 'bg-blue-500' : 'bg-slate-200 dark:bg-slate-700'}`}
                />
              )}
            </div>
            <div className="flex-1 pb-8">
              <div className="flex items-center gap-2">
                <input
                  className="text-sm font-semibold bg-transparent border-none focus:ring-0 text-slate-800 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-600"
                  value={step.title}
                  onChange={(e) => updateStep(i, 'title', e.target.value)}
                  placeholder="Step title..."
                />
                {steps.length > 1 && (
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Remove step ${i + 1}`}
                    onClick={() => removeStep(i)}
                    className="p-1 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all"
                  >
                    <Trash2Icon className="w-3 h-3" />
                  </button>
                )}
              </div>
              <textarea
                className="w-full text-sm text-slate-600 dark:text-slate-400 bg-transparent border-none focus:ring-0 resize-none mt-1.5 placeholder:text-slate-300 dark:placeholder:text-slate-600"
                value={step.description ?? ''}
                onChange={(e) => updateStep(i, 'description', e.target.value)}
                placeholder="Description..."
                rows={2}
              />
            </div>
          </div>
        ))}
      </div>
      <button
        tabIndex={0}
        onClick={addStep}
        className="flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 mt-2 transition-colors"
      >
        <PlusIcon className="w-4 h-4" />
        Add Step
      </button>
    </div>
  );
};

/**
 * Timeline Block
 */
export const TimelineBlock = ({ block, onUpdate }: BlockComponentProps) => {
  interface TimelineItem {
    date: string;
    title: string;
    description: string;
  }
  const items = (block.props?.items as TimelineItem[]) || [
    { date: '2024-01', title: 'Event 1', description: '' },
    { date: '2024-02', title: 'Event 2', description: '' },
  ];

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
        items: [...items, { date: '', title: `Event ${items.length + 1}`, description: '' }],
      },
    });
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) return;
    onUpdate({
      props: { ...block.props, items: items.filter((_: TimelineItem, i: number) => i !== index) },
    });
  };

  return (
    <div
      className="my-3 border-s-2 border-slate-300 dark:border-slate-700 ps-5"
      contentEditable={false}
    >
      {items.map((item, i) => (
        <div key={i} className="relative pb-7 group">
          <div className="absolute start-[-23px] w-4 h-4 rounded-full bg-white dark:bg-slate-900 border-2 border-blue-500 shadow-sm" />
          <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500 mb-1.5">
            <ClockIcon className="w-3 h-3" />
            <input
              className="bg-transparent border-none focus:ring-0 text-xs font-medium placeholder:text-slate-300 dark:placeholder:text-slate-600"
              value={(item.date as string) || ''}
              onChange={(e) => updateItem(i, 'date', e.target.value)}
              placeholder="Date..."
            />
            {items.length > 1 && (
              <button
                tabIndex={0}
                type="button"
                aria-label={`Remove timeline item ${i + 1}`}
                onClick={() => removeItem(i)}
                className="p-1 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all ms-auto"
              >
                <Trash2Icon className="w-3 h-3" />
              </button>
            )}
          </div>
          <input
            className="text-sm font-semibold bg-transparent border-none focus:ring-0 w-full text-slate-800 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-600"
            value={(item.title as string) || ''}
            onChange={(e) => updateItem(i, 'title', e.target.value)}
            placeholder="Event title..."
          />
          <textarea
            className="w-full text-sm text-slate-600 dark:text-slate-400 bg-transparent border-none focus:ring-0 resize-none mt-1.5 placeholder:text-slate-300 dark:placeholder:text-slate-600"
            value={(item.description as string) ?? ''}
            onChange={(e) => updateItem(i, 'description', e.target.value)}
            placeholder="Description..."
            rows={2}
          />
        </div>
      ))}
      <button
        tabIndex={0}
        onClick={addItem}
        className="flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
      >
        <PlusIcon className="w-4 h-4" />
        Add Event
      </button>
    </div>
  );
};
