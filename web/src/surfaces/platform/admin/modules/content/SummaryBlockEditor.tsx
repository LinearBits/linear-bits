import { escapeHtml } from '@/lib/utils/escapeHtml';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@linearbits/shared/ui/cn';
import { inputCls } from '@admin/shell/forms/adminFormUi';
import { TiptapBlockNotesEditor } from '@/components/shared/TiptapBlockEditor';
import { createBlock, type Block } from '@/components/shared/tiptapBlockCompat';

/**
 * The blocks `blocksToText` writes as markdown and reads back as themselves; the
 * summary stores text, so any other block would vanish on save.
 */
const SUMMARY_BLOCK_TYPES: readonly string[] = [
  'paragraph',
  'heading-1',
  'heading-2',
  'heading-3',
  'bullet-list',
  'numbered-list',
  'check-list',
  'quote',
  'code',
  'divider',
];

function stripHtmlToPlain(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '_$2_')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

/** Code spans stay literal, and `_x_` is emphasis only between non-word characters (not `max_sum`). */
function escapeWithInlineCode(text: string): string {
  return escapeHtml(text)
    .split(/(`[^`]+`)/)
    .map((part, i) =>
      i % 2 === 1
        ? `<code>${part.slice(1, -1)}</code>`
        : part
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/(^|\W)_([^_]+)_(?!\w)/g, '$1<em>$2</em>'),
    )
    .join('');
}

function textToBlocks(text: string): Block[] {
  const trimmed = text.trim();
  if (!trimmed) {
    return [createBlock('paragraph', '')];
  }
  const paragraphs = trimmed.split(/\n{2,}/);
  const blocks: Block[] = [];
  for (const para of paragraphs) {
    const line = para.trim();
    if (!line) continue;
    const fencedMatch = /^```([a-zA-Z0-9_-]*)\n([\s\S]*?)\n?```$/.exec(line);
    if (fencedMatch) {
      const language = fencedMatch[1]?.trim() || '';
      const codeContent = (fencedMatch[2] ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      blocks.push(createBlock('code', codeContent, language ? { language } : {}));
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(line)) {
      blocks.push(createBlock('divider', ''));
      continue;
    }
    if (line.startsWith('### ')) {
      blocks.push(createBlock('heading-3', escapeWithInlineCode(line.slice(4))));
    } else if (line.startsWith('## ')) {
      blocks.push(createBlock('heading-2', escapeWithInlineCode(line.slice(3))));
    } else if (line.startsWith('# ')) {
      blocks.push(createBlock('heading-1', escapeWithInlineCode(line.slice(2))));
    } else if (line.startsWith('> ')) {
      blocks.push(createBlock('quote', escapeWithInlineCode(line.slice(2))));
    } else if (/^[-*]\s+\[[ xX]\]\s+/.test(line)) {
      for (const item of line.split('\n')) {
        const match = /^[-*]\s+\[([ xX])\]\s+(.*)$/.exec(item.trim());
        if (match) {
          const checked = match[1]?.toLowerCase() === 'x';
          const content = escapeWithInlineCode((match[2] ?? '').trim());
          blocks.push(createBlock('check-list', content, { checked }));
        }
      }
    } else if (/^\d+\.\s+/.test(line)) {
      for (const item of line.split('\n')) {
        const cleaned = item.replace(/^\d+\.\s+/, '').trim();
        if (cleaned) blocks.push(createBlock('numbered-list', escapeWithInlineCode(cleaned)));
      }
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      for (const item of line.split('\n')) {
        const cleaned = item.replace(/^[-*]\s+/, '').trim();
        if (cleaned) blocks.push(createBlock('bullet-list', escapeWithInlineCode(cleaned)));
      }
    } else {
      blocks.push(createBlock('paragraph', escapeWithInlineCode(line)));
    }
  }
  return blocks.length > 0 ? blocks : [createBlock('paragraph', '')];
}

function blocksToText(blocks: readonly Block[]): string {
  const out: string[] = [];
  for (const block of blocks) {
    const content = stripHtmlToPlain(block.content);
    if (!content && block.type !== 'divider') continue;
    switch (block.type) {
      case 'heading-1':
        out.push(`# ${content}`);
        break;
      case 'heading-2':
        out.push(`## ${content}`);
        break;
      case 'heading-3':
        out.push(`### ${content}`);
        break;
      case 'bullet-list':
        out.push(`- ${content}`);
        break;
      case 'numbered-list':
        out.push(`1. ${content}`);
        break;
      case 'check-list':
        out.push(`- [${block.props?.checked === true ? 'x' : ' '}] ${content}`);
        break;
      case 'quote':
      case 'callout':
        out.push(`> ${content}`);
        break;
      case 'code': {
        const lang = typeof block.props?.language === 'string' ? block.props.language.trim() : '';
        out.push(`\`\`\`${lang}\n${content}\n\`\`\``);
        break;
      }
      case 'divider':
        out.push('---');
        break;
      default:
        out.push(content);
        break;
    }
  }
  return out.join('\n\n');
}

export function SummaryBlockEditor({
  value,
  onChange,
  disabled = false,
  placeholder = 'Write summary or type / for commands...',
  minHeightClass = 'min-h-[80px]',
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  placeholder?: string;
  minHeightClass?: string;
}) {
  const [mode, setMode] = useState<'plain' | 'block'>('plain');
  const [blocks, setBlocks] = useState<Block[]>(() => textToBlocks(value));
  const lastEmittedValueRef = useRef<string>(value);

  useEffect(() => {
    if (value !== lastEmittedValueRef.current) {
      lastEmittedValueRef.current = value;
      setBlocks(textToBlocks(value));
    }
  }, [value]);

  const switchMode = (nextMode: 'plain' | 'block') => {
    if (nextMode === mode) return;
    if (nextMode === 'block') {
      lastEmittedValueRef.current = value;
      setBlocks(textToBlocks(value));
    }
    setMode(nextMode);
  };

  return (
    <div className="flex flex-col-reverse gap-1.5">
      {mode === 'block' ? (
        <div className="rounded-lg border border-edge bg-panel p-2">
          <TiptapBlockNotesEditor
            value={JSON.stringify(blocks)}
            allowedTypes={SUMMARY_BLOCK_TYPES}
            readOnly={disabled}
            flushOnBlur
            onChange={(nextJson) => {
              let parsed: Block[];
              try {
                parsed = JSON.parse(nextJson) as Block[];
              } catch {
                return;
              }
              const nextText = blocksToText(parsed);
              lastEmittedValueRef.current = nextText;
              setBlocks(parsed);
              onChange(nextText);
            }}
          />
        </div>
      ) : (
        <textarea
          className={cn(inputCls, minHeightClass)}
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(e) => {
            lastEmittedValueRef.current = e.target.value;
            onChange(e.target.value);
          }}
        />
      )}
      <div className="flex items-center justify-end gap-1">
        <div
          role="group"
          aria-label="Summary editor mode"
          className="inline-flex rounded-md border border-edge bg-panel2 p-0.5 text-[10px]"
        >
          <button
            tabIndex={0}
            type="button"
            aria-pressed={mode === 'plain'}
            onClick={() => switchMode('plain')}
            className={cn(
              'rounded px-2 py-0.5 font-medium transition',
              mode === 'plain' ? 'bg-accent/15 text-accent' : 'text-ink3 hover:text-ink',
            )}
          >
            Plain text
          </button>
          <button
            tabIndex={0}
            type="button"
            // Only entering the block editor needs a writable field: a summary
            // that turned read-only mid-edit otherwise had no way back to plain.
            disabled={disabled && mode === 'plain'}
            aria-pressed={mode === 'block'}
            onClick={() => switchMode('block')}
            className={cn(
              'rounded px-2 py-0.5 font-medium transition',
              mode === 'block' ? 'bg-accent/15 text-accent' : 'text-ink3 hover:text-ink',
            )}
          >
            Block Editor
          </button>
        </div>
      </div>
    </div>
  );
}
