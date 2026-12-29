/**
 * Content Block Components
 * Banner, Card, Highlight, Testimonial, Gallery, Comparison
 */

import React, { useRef, useState } from 'react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/table';
import type { BlockComponentProps } from '../types';
import { EditableContent } from '../EditableContent';
import { readFileAsDataUrl } from '../local';
import { pushAppToast } from '../toast';
import { safeImageSrc } from './embedFrame';
import {
  AlertTriangleIcon,
  AlertCircleIcon,
  CheckCircleIcon,
  InfoIcon,
  ImageIcon as ImageIcon,
  QuoteIcon,
  PlusIcon,
  Trash2Icon,
  Loader2Icon,
  UserIcon,
} from 'lucide-react';

/**
 * Banner Block
 */
export const BannerBlock = ({
  block,
  onUpdate,
  onFocus,
  onKeyDown,
  onInput,
}: BlockComponentProps) => {
  const type = (block.props?.type as string) || 'info';
  const infoType = {
    icon: InfoIcon,
    bg: 'bg-blue-50 dark:bg-blue-900/20',
    border: 'border-blue-200/50 dark:border-blue-800/50',
    text: 'text-blue-700 dark:text-blue-300',
    iconColor: 'text-blue-500',
  };
  const types: Record<
    string,
    { icon: React.ElementType; bg: string; border: string; text: string; iconColor: string }
  > = {
    info: infoType,
    warning: {
      icon: AlertTriangleIcon,
      bg: 'bg-yellow-50 dark:bg-yellow-900/20',
      border: 'border-yellow-200/50 dark:border-yellow-800/50',
      text: 'text-yellow-700 dark:text-yellow-300',
      iconColor: 'text-yellow-500',
    },
    error: {
      icon: AlertCircleIcon,
      bg: 'bg-red-50 dark:bg-red-900/20',
      border: 'border-red-200/50 dark:border-red-800/50',
      text: 'text-red-700 dark:text-red-300',
      iconColor: 'text-red-500',
    },
    success: {
      icon: CheckCircleIcon,
      bg: 'bg-green-50 dark:bg-green-900/20',
      border: 'border-green-200/50 dark:border-green-800/50',
      text: 'text-green-700 dark:text-green-300',
      iconColor: 'text-green-500',
    },
  };

  // A peer's or a callout's `tip`/`note` shares this prop; draw it as info rather than crash.
  const config = types[type] ?? infoType;
  const Icon = config.icon;

  return (
    <div
      className={`my-3 p-3.5 rounded-xl border ${config.bg} ${config.border} shadow-sm`}
      contentEditable={false}
    >
      <div className="flex items-start gap-2.5">
        <Icon className={`w-5 h-5 mt-0.5 ${config.iconColor}`} />
        <div className="flex-1">
          <EditableContent
            id={`editor-block-${block.id}`}
            className={`text-[15px] leading-[1.7] font-medium ${config.text} outline-none`}
            content={block.content || ''}
            placeholder="Banner message..."
            onFocus={onFocus}
            onKeyDown={(e: any) => {
              e.stopPropagation();
              onKeyDown?.(e);
            }}
            onInput={onInput}
          />
        </div>
      </div>
      <div className="flex gap-1 mt-2 ms-7">
        {Object.keys(types).map((t) => (
          <button
            tabIndex={0}
            key={t}
            aria-pressed={type === t}
            onClick={() => onUpdate({ props: { ...block.props, type: t } })}
            className={`px-2 py-0.5 text-[11px] rounded-md capitalize font-medium transition-all ${
              type === t
                ? 'bg-white/70 dark:bg-slate-800/70 shadow-sm'
                : 'hover:bg-white/40 dark:hover:bg-slate-800/40'
            }`}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  );
};

/**
 * Card Block
 */
export const CardBlock = ({ block, onUpdate }: BlockComponentProps) => {
  return (
    <div
      className="my-3 rounded-xl border border-slate-200/50 dark:border-slate-700/50 overflow-hidden bg-white dark:bg-slate-900/50 shadow-md"
      contentEditable={false}
    >
      {safeImageSrc(block.props?.image) && (
        <img
          src={safeImageSrc(block.props?.image)}
          alt=""
          className="w-full h-36 object-cover"
          loading="lazy"
        />
      )}
      <div className="p-3.5">
        <input
          className="text-lg font-bold bg-transparent border-none focus:ring-0 w-full text-slate-900 dark:text-slate-100 placeholder:text-slate-300 dark:placeholder:text-slate-700"
          value={(block.props?.title as string) || ''}
          onChange={(e) => onUpdate({ props: { ...block.props, title: e.target.value } })}
          placeholder="Card Title"
        />
        <textarea
          className="w-full text-sm text-slate-600 dark:text-slate-400 bg-transparent border-none focus:ring-0 resize-none mt-2 placeholder:text-slate-300 dark:placeholder:text-slate-600"
          value={(block.props?.description as string) || ''}
          onChange={(e) => onUpdate({ props: { ...block.props, description: e.target.value } })}
          placeholder="Description..."
          rows={2}
        />
      </div>
    </div>
  );
};

/**
 * Highlight Block
 */
export const HighlightBlock = ({
  block,
  onUpdate,
  onFocus,
  onKeyDown,
  onInput,
}: BlockComponentProps) => {
  const color = (block.props?.color as string) || 'yellow';
  const colors: Record<string, string> = {
    yellow:
      'bg-yellow-100 dark:bg-yellow-900/30 border-yellow-200/50 dark:border-yellow-800/50 text-yellow-900 dark:text-yellow-100',
    green:
      'bg-green-100 dark:bg-green-900/30 border-green-200/50 dark:border-green-800/50 text-green-900 dark:text-green-100',
    blue: 'bg-blue-100 dark:bg-blue-900/30 border-blue-200/50 dark:border-blue-800/50 text-blue-900 dark:text-blue-100',
    pink: 'bg-pink-100 dark:bg-pink-900/30 border-pink-200/50 dark:border-pink-800/50 text-pink-900 dark:text-pink-100',
    purple:
      'bg-purple-100 dark:bg-purple-900/30 border-purple-200/50 dark:border-purple-800/50 text-purple-900 dark:text-purple-100',
  };

  const colorDots: Record<string, string> = {
    yellow: 'bg-yellow-400',
    green: 'bg-green-500',
    blue: 'bg-blue-500',
    pink: 'bg-pink-500',
    purple: 'bg-purple-500',
  };

  return (
    <div
      className={`my-3 p-3.5 rounded-xl border ${colors[color]} shadow-sm`}
      contentEditable={false}
    >
      <EditableContent
        id={`editor-block-${block.id}`}
        className="text-[15px] leading-[1.7] outline-none"
        content={block.content || ''}
        placeholder="Highlight..."
        onFocus={onFocus}
        onKeyDown={(e: any) => {
          e.stopPropagation();
          onKeyDown?.(e);
        }}
        onInput={onInput}
      />
      <div className="flex gap-1 mt-2">
        {Object.keys(colors).map((c) => (
          <button
            tabIndex={0}
            key={c}
            onClick={() => onUpdate({ props: { ...block.props, color: c } })}
            className={`w-4 h-4 rounded-full ${colorDots[c]} transition-all ${color === c ? 'ring-2 ring-offset-2 ring-slate-400 dark:ring-slate-600 scale-110' : 'opacity-50 hover:opacity-100'}`}
            title={c.charAt(0).toUpperCase() + c.slice(1)}
            aria-pressed={color === c}
          />
        ))}
      </div>
    </div>
  );
};

/**
 * Testimonial Block
 */
export const TestimonialBlock = ({ block, onUpdate }: BlockComponentProps) => {
  return (
    <div
      className="my-3 p-5 bg-gradient-to-br from-slate-50/80 to-slate-100/80 dark:from-slate-800/30 dark:to-slate-900/30 rounded-xl border border-slate-200/50 dark:border-slate-700/50 shadow-md"
      contentEditable={false}
    >
      <QuoteIcon className="w-7 h-7 text-slate-300 dark:text-slate-600 mb-3" />
      <textarea
        className="w-full text-[17px] italic text-slate-700 dark:text-slate-300 bg-transparent border-none focus:ring-0 resize-none leading-relaxed placeholder:text-slate-300 dark:placeholder:text-slate-600"
        value={(block.props?.quote as string) || ''}
        onChange={(e) => onUpdate({ props: { ...block.props, quote: e.target.value } })}
        placeholder="Testimonial quote..."
        rows={3}
      />
      <div className="flex items-center gap-3 mt-4 pt-3 border-t border-slate-200 dark:border-slate-700/50">
        <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center">
          <UserIcon className="w-5 h-5 text-slate-400 dark:text-slate-500" />
        </div>
        <div>
          <input
            className="text-sm font-semibold bg-transparent border-none focus:ring-0 text-slate-800 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-600"
            value={(block.props?.author as string) || ''}
            onChange={(e) => onUpdate({ props: { ...block.props, author: e.target.value } })}
            placeholder="Name"
          />
          <input
            className="text-xs text-slate-500 dark:text-slate-400 bg-transparent border-none focus:ring-0 block placeholder:text-slate-300 dark:placeholder:text-slate-600"
            value={(block.props?.role as string) || ''}
            onChange={(e) => onUpdate({ props: { ...block.props, role: e.target.value } })}
            placeholder="Role"
          />
        </div>
      </div>
    </div>
  );
};

/**
 * Gallery Block
 */
export const GalleryBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const [uploading, setUploading] = useState(false);
  const propsRef = useRef(block.props);
  propsRef.current = block.props;
  const images = Array.isArray(block.props?.images) ? (block.props.images as string[]) : [];
  const columns = (block.props?.columns as number) || 3;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target?.files;
    const files = fileList ? Array.from(fileList) : [];
    // Reset so choosing the same picture again still fires.
    if (e.target) e.target.value = '';
    if (!files.length) return;

    // Client-side MIME type guard — the 'accept' attribute is advisory only;
    // validate the actual file type before reading.
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length < files.length) {
      pushAppToast(
        imageFiles.length
          ? 'Some files were not pictures and were left out.'
          : 'That file is not a picture.',
        'bad',
      );
    }
    if (!imageFiles.length) return;

    setUploading(true);
    try {
      // A reader with no error path never settled, leaving the spinner up for good.
      const newImages = await Promise.all(
        imageFiles.map((file) => readFileAsDataUrl(file).catch(() => null)),
      );
      const added = newImages.filter(Boolean);
      if (!added.length) return;
      // A picture removed while these were read stays removed.
      const latest = propsRef.current;
      const kept = Array.isArray(latest?.images) ? latest.images : [];
      onUpdate({ props: { ...latest, images: [...kept, ...added] } });
    } catch (error) {
      console.error('ContentBlocks.handleUpload', error);
    } finally {
      setUploading(false);
    }
  };

  const removeImage = (index: number) => {
    onUpdate({
      props: { ...block.props, images: images.filter((_: string, i: number) => i !== index) },
    });
  };

  return (
    <div className="my-3" contentEditable={false}>
      <div className="flex items-center gap-1.5 mb-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Columns:</span>
        {[2, 3, 4, 5].map((c) => (
          <button
            tabIndex={0}
            key={c}
            aria-label={`${c} columns`}
            aria-pressed={columns === c}
            onClick={() => onUpdate({ props: { ...block.props, columns: c } })}
            className={`w-6 h-6 text-xs font-semibold rounded-md transition-all ${
              columns === c
                ? 'bg-blue-500 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {c}
          </button>
        ))}
      </div>
      <div
        className={`grid gap-2`}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {images.map((img: string, i: number) => (
          // Use index as key — data URLs can be many KB, making them poor keys
          <div key={i} className="relative group aspect-square">
            <img
              src={safeImageSrc(img) || undefined}
              alt=""
              className="w-full h-full object-cover rounded-lg shadow-sm"
              loading="lazy"
            />
            <button
              tabIndex={0}
              type="button"
              aria-label={`Remove image ${i + 1}`}
              onClick={() => removeImage(i)}
              className="absolute top-1.5 end-1.5 p-1 bg-red-500/90 backdrop-blur-sm text-white rounded-full opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition-all hover:bg-red-600 shadow-md"
            >
              <Trash2Icon className="w-3 h-3" />
            </button>
          </div>
        ))}
        <label className="aspect-square border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl flex items-center justify-center cursor-pointer focus-within:ring-2 focus-within:ring-blue-500 hover:border-blue-400 dark:hover:border-blue-600 hover:bg-blue-50/30 dark:hover:bg-blue-900/10 transition-all">
          {uploading ? (
            <Loader2Icon className="w-5 h-5 animate-spin text-slate-400" />
          ) : (
            <div className="text-center">
              <ImageIcon className="w-5 h-5 text-slate-400 dark:text-slate-500 mx-auto mb-1" />
              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Add
              </span>
            </div>
          )}
          <input
            type="file"
            accept="image/*"
            multiple
            aria-label="Add pictures"
            className="sr-only"
            onChange={(event) => {
              void handleUpload(event);
            }}
          />
        </label>
      </div>
    </div>
  );
};

/**
 * Comparison Block
 */
interface ComparisonItem {
  name: string;
  features: number[];
}

export const ComparisonBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const items = (block.props?.items as ComparisonItem[]) || [
    { name: 'Option A', features: [] },
    { name: 'Option B', features: [] },
  ];
  const features = (block.props?.features as string[]) || ['Feature 1', 'Feature 2', 'Feature 3'];

  const toggleFeature = (itemIndex: number, featureIndex: number) => {
    // Deep-clone the items array before mutation to keep state updates pure
    const newItems = items.map((item, idx) =>
      idx === itemIndex ? { ...item, features: [...(item.features || [])] } : { ...item },
    );
    const target = newItems[itemIndex];
    if (!target) return;
    const currentFeatures = target.features;
    if (currentFeatures.includes(featureIndex)) {
      target.features = currentFeatures.filter((f: number) => f !== featureIndex);
    } else {
      target.features = [...currentFeatures, featureIndex];
    }
    onUpdate({ props: { ...block.props, items: newItems } });
  };

  const updateFeature = (index: number, value: string) => {
    const newFeatures = [...features];
    newFeatures[index] = value;
    onUpdate({ props: { ...block.props, features: newFeatures } });
  };

  const updateItemName = (index: number, value: string) => {
    // Deep-clone to avoid mutating existing state
    const newItems = items.map((item, idx) =>
      idx === index ? { ...item, name: value } : { ...item },
    );
    onUpdate({ props: { ...block.props, items: newItems } });
  };

  return (
    <div
      className="my-3 overflow-x-auto rounded-xl border border-slate-200/50 dark:border-slate-700/50 shadow-sm"
      contentEditable={false}
    >
      <Table className="w-full border-collapse bg-white dark:bg-slate-900/50">
        <TableHeader className="bg-slate-50 dark:bg-slate-800/50">
          <TableRow>
            <TableHead className="p-3 text-left text-xs font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
              Features
            </TableHead>
            {items.map((item, i) => (
              <TableHead
                key={i}
                className="p-3 text-center border-b border-slate-200 dark:border-slate-700"
              >
                <input
                  className="text-sm font-bold bg-transparent border-none focus:ring-0 text-center text-slate-800 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-600"
                  value={item.name}
                  onChange={(e) => updateItemName(i, e.target.value)}
                  placeholder={`Option ${i + 1}`}
                />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {features.map((feature, fi) => (
            <TableRow
              key={fi}
              className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
            >
              <TableCell className="p-3 border-b border-slate-200/50 dark:border-slate-700/50">
                <input
                  className="text-sm bg-transparent border-none focus:ring-0 text-slate-700 dark:text-slate-300 placeholder:text-slate-300 dark:placeholder:text-slate-600 w-full"
                  value={feature}
                  onChange={(e) => updateFeature(fi, e.target.value)}
                  placeholder={`Feature ${fi + 1}`}
                />
              </TableCell>
              {items.map((item, ii) => (
                <TableCell
                  key={ii}
                  className="p-3 text-center border-b border-slate-200/50 dark:border-slate-700/50"
                >
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`${item.name || `Option ${ii + 1}`} has ${feature || `feature ${fi + 1}`}`}
                    aria-pressed={(item.features || []).includes(fi)}
                    onClick={() => toggleFeature(ii, fi)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-all shadow-sm ${
                      (item.features || []).includes(fi)
                        ? 'bg-emerald-500 text-white scale-110'
                        : 'bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600'
                    }`}
                  >
                    {(item.features || []).includes(fi) && <CheckCircleIcon className="w-4 h-4" />}
                  </button>
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <button
        tabIndex={0}
        onClick={() =>
          onUpdate({
            props: { ...block.props, features: [...features, `Feature ${features.length + 1}`] },
          })
        }
        className="m-3 text-sm text-slate-500 dark:text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 flex items-center gap-1.5 font-medium transition-colors"
      >
        <PlusIcon className="w-4 h-4" />
        Add Feature
      </button>
    </div>
  );
};
