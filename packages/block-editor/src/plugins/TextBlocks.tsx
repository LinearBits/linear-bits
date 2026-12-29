/**
 * Text Block Components
 * Code, Callout, Toggle blocks with rich formatting
 */

import React, { useEffect, useRef, useState } from 'react';
import { ChevronRightIcon, ChevronDownIcon, CopyIcon, CalculatorIcon } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import {
  PasteLanguageSuggestion,
  useCodeLanguageDetectorContext,
  usePasteLanguageSuggestion,
} from '../pasteLanguageSuggestion';
import { CODE_LANGUAGES, CALLOUT_TYPES } from '../constants';
import { sanitizeHtml } from '../local';
import type { BlockComponentProps } from '../types';
import { EditableContent } from '../EditableContent';

/**
 * Lines the code shows, for the gutter. A break is `\n` text (Chrome, Safari)
 * or a `<br>` (Firefox), and a trailing break draws no line of its own: the
 * browser adds it so the caret has a line to sit on.
 */
export function codeLineCount(content: string): number {
  const text = (content || '').replace(/<br\s*\/?>/gi, '\n');
  return Math.max(1, text.split('\n').length - (text.endsWith('\n') ? 1 : 0));
}

/** The code's text nodes and `<br>`s in order, each with the text it shows. */
function codeSegments(root: Node): { node: Node; text: string }[] {
  const segments: { node: Node; text: string }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) segments.push({ node, text: node.nodeValue ?? '' });
    else if (node.nodeName === 'BR') segments.push({ node, text: '\n' });
  }
  return segments;
}

function codePointAt(root: Node, offset: number): [Node, number] {
  let rest = offset;
  for (const { node, text } of codeSegments(root)) {
    if (node.nodeType === Node.TEXT_NODE && rest <= text.length) return [node, rest];
    if (rest === 0) {
      return [node.parentNode!, Array.prototype.indexOf.call(node.parentNode!.childNodes, node)];
    }
    rest -= text.length;
  }
  return [root, root.childNodes.length];
}

/** Removes up to one indent (two spaces or a tab) from the start of the caret's line. */
function outdentCaretLine(code: HTMLElement): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !code.contains(sel.getRangeAt(0).startContainer)) {
    return false;
  }
  const before = document.createRange();
  before.setStart(code, 0);
  before.setEnd(sel.getRangeAt(0).startContainer, sel.getRangeAt(0).startOffset);
  const caret = codeSegments(before.cloneContents())
    .map((s) => s.text)
    .join('').length;
  const text = codeSegments(code)
    .map((s) => s.text)
    .join('');
  const lineStart = text.lastIndexOf('\n', caret - 1) + 1;
  const indent = /^(\t| {1,2})/.exec(text.slice(lineStart))?.[0].length ?? 0;
  if (!indent) return false;
  const cut = document.createRange();
  cut.setStart(...codePointAt(code, lineStart));
  cut.setEnd(...codePointAt(code, lineStart + indent));
  cut.deleteContents();
  const next = document.createRange();
  next.setStart(...codePointAt(code, caret - Math.min(indent, caret - lineStart)));
  next.collapse(true);
  sel.removeAllRanges();
  sel.addRange(next);
  return true;
}

/**
 * Code block with a language label and line numbers
 */
export const CodeBlock = ({
  block,
  onUpdate,
  onFocus,
  onKeyDown,
  onInput,
}: BlockComponentProps) => {
  const language =
    typeof block.props?.language === 'string' && block.props.language
      ? block.props.language
      : 'javascript';
  const showLineNumbers = block.props?.lineNumbers !== false;
  const fileName = block.props?.fileName || '';
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    },
    [],
  );
  // Tab indents here, so Escape arms the next Tab (either way) to leave the block.
  const leaveOnTabRef = useRef(false);
  const preRef = useRef<HTMLPreElement>(null);
  const keysHintId = `code-keys-${block.id}`;
  useEffect(() => {
    preRef.current?.querySelector('code')?.setAttribute('aria-describedby', keysHintId);
  }, [keysHintId]);

  const selectedLang = CODE_LANGUAGES.find((l) => l.id === language) ?? CODE_LANGUAGES[0]!;
  // A pasted snippet in another language gets a Switch/Dismiss offer; a host
  // without a detector (guests, plain harnesses) never asks.
  const detectLanguage = useCodeLanguageDetectorContext();
  const pasteLanguage = usePasteLanguageSuggestion({
    lang: language,
    languages: CODE_LANGUAGES,
    detect: detectLanguage,
    onSwitch: (id) => onUpdate({ props: { ...block.props, language: id } }),
  });

  const handleCopy = () => {
    // The content is the editable's innerHTML: stripping tags alone copied
    // `a &lt; b &amp;&amp; c` and dropped `<br>` line breaks. Parse it instead.
    const html = (block.content || '').replace(/<br\s*\/?>/gi, '\n');
    const plainText = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
    // `navigator.clipboard` is undefined outside secure contexts; start from a
    // resolved promise so that throw lands in the catch below.
    void Promise.resolve()
      .then(() => navigator.clipboard.writeText(plainText))
      .then(() => {
        setCopied(true);
        // Restart the badge window on repeat clicks instead of stacking timers.
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {
        // Clipboard denied (permissions / insecure context): show no false "copied".
      });
  };

  return (
    <div
      className="my-3 rounded-lg overflow-hidden border border-slate-700/50 dark:border-slate-700 shadow-lg"
      contentEditable={false}
    >
      {/* Code header - Compact & Premium */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-gradient-to-r from-slate-800 to-slate-900 dark:from-slate-900 dark:to-black border-b border-slate-700/50">
        <div className="flex items-center gap-2">
          {/* Window controls - Smaller */}
          <div className="flex gap-1">
            <div className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
            <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/80" />
            <div className="w-2.5 h-2.5 rounded-full bg-green-500/80" />
          </div>
          <input
            aria-label="File name"
            className="bg-transparent text-xs text-slate-400 border-none p-0 focus:ring-0 w-28 placeholder:text-slate-600"
            placeholder="filename"
            value={fileName as string}
            onChange={(e) => onUpdate({ props: { ...block.props, fileName: e.target.value } })}
          />
        </div>
        <div className="flex items-center gap-1.5">
          {/* Language selector - Compact */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                tabIndex={0}
                type="button"
                aria-label={`Language: ${selectedLang.label}`}
                className="flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-700 rounded-md transition-all"
              >
                <div
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: selectedLang.color }}
                />
                {selectedLang.label}
                <ChevronDownIcon className="w-3 h-3" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="max-h-60 overflow-auto w-44">
              {CODE_LANGUAGES.map((lang) => (
                <DropdownMenuItem
                  key={lang.id}
                  onClick={() => onUpdate({ props: { ...block.props, language: lang.id } })}
                  className="flex items-center gap-2 text-xs py-1.5"
                >
                  <div className="w-2 h-2 rounded-full" style={{ backgroundColor: lang.color }} />
                  {lang.label}
                  {lang.id === language && <span className="ml-auto text-blue-500 text-xs">✓</span>}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Line numbers toggle */}
          <button
            tabIndex={0}
            type="button"
            aria-label={showLineNumbers ? 'Hide line numbers' : 'Show line numbers'}
            aria-pressed={showLineNumbers}
            onClick={() => onUpdate({ props: { ...block.props, lineNumbers: !showLineNumbers } })}
            className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-all ${
              showLineNumbers
                ? 'bg-slate-700 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-700'
            }`}
            title={showLineNumbers ? 'Hide line numbers' : 'Show line numbers'}
          >
            #
          </button>

          {/* Copy button with state */}
          <button
            tabIndex={0}
            type="button"
            aria-label={copied ? 'Copied' : 'Copy code'}
            onClick={handleCopy}
            className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-all flex items-center gap-1 ${
              copied
                ? 'bg-emerald-500 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-700'
            }`}
            title={copied ? 'Copied!' : 'Copy code'}
          >
            <CopyIcon className="w-3 h-3" />
            {copied && <span>✓</span>}
          </button>
        </div>
      </div>

      <PasteLanguageSuggestion
        suggestion={pasteLanguage.suggestion}
        onAccept={pasteLanguage.accept}
        onDismiss={pasteLanguage.dismiss}
        className="flex flex-wrap items-center gap-1.5 px-3 py-1 text-[11px] text-slate-300 bg-slate-800 border-b border-slate-700/50 [&>[role=status]]:mr-auto"
        actionClassName="px-2 py-0.5 rounded-md font-medium text-slate-300 hover:text-white hover:bg-slate-700 transition-all"
      />

      {/* Code content - Enhanced */}
      <div className="relative bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 dark:from-black dark:via-slate-950 dark:to-black">
        {showLineNumbers && (
          <div className="absolute left-0 top-0 bottom-0 w-12 bg-slate-950/60 border-r border-slate-700/50 text-right pr-3 pt-3 pb-3 text-xs text-slate-600 select-none font-mono leading-[1.7] backdrop-blur-sm">
            {Array.from({ length: codeLineCount(block.content || '') }, (_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
        )}
        <span id={keysHintId} className="sr-only">
          Tab indents and Shift+Tab outdents. Press Escape, then Tab, to leave the code block.
        </span>
        <pre
          ref={preRef}
          onPaste={pasteLanguage.onPaste}
          className={`bg-transparent text-slate-100 p-3 font-mono text-[13px] leading-[1.7] overflow-x-auto ${showLineNumbers ? 'pl-14' : ''} max-h-[500px] overflow-y-auto`}
        >
          <EditableContent
            tagName="code"
            id={`editor-block-${block.id}`}
            className="outline-none block whitespace-pre-wrap selection:bg-blue-500/30"
            content={block.content || ''}
            placeholder="// Start typing code..."
            onKeyDown={(e: any) => {
              e.stopPropagation();
              if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
                onKeyDown?.(e);
                return;
              }
              const leaving = leaveOnTabRef.current;
              leaveOnTabRef.current = e.key === 'Escape';
              // Escape armed this Tab: let the browser move focus out of the block.
              if (e.key === 'Tab' && leaving) return;
              if (e.key === 'Tab' && e.shiftKey) {
                e.preventDefault();
                if (outdentCaretLine(e.currentTarget)) {
                  e.currentTarget.dispatchEvent(new Event('input', { bubbles: true }));
                }
                return;
              }
              // Handle Tab for indentation using Selection/Range API
              // (document.execCommand is deprecated)
              if (e.key === 'Tab') {
                e.preventDefault();
                const sel = window.getSelection();
                if (sel && sel.rangeCount > 0) {
                  const range = sel.getRangeAt(0);
                  range.deleteContents();
                  const textNode = document.createTextNode('  ');
                  range.insertNode(textNode);
                  range.setStartAfter(textNode);
                  range.setEndAfter(textNode);
                  sel.removeAllRanges();
                  sel.addRange(range);
                  // Trigger onInput manually so block content syncs
                  const inputEvent = new Event('input', { bubbles: true });
                  e.currentTarget.dispatchEvent(inputEvent);
                }
              } else {
                onKeyDown?.(e);
              }
            }}
            onInput={onInput as any}
            onFocus={onFocus}
          />
        </pre>
      </div>
    </div>
  );
};

/**
 * Enhanced Callout Block with multiple styles
 */
export const CalloutBlock = ({
  block,
  onUpdate,
  onFocus,
  onKeyDown,
  onInput,
}: BlockComponentProps) => {
  const calloutType = block.props?.type || 'info';
  const callout = CALLOUT_TYPES.find((c) => c.id === calloutType) ?? CALLOUT_TYPES[0]!;
  const Icon = callout.icon;
  const customIcon =
    (typeof block.calloutIcon === 'string' && block.calloutIcon.trim()) ||
    (typeof block.props?.icon === 'string' && block.props.icon.trim()) ||
    '';

  return (
    <div
      className={`my-3 flex gap-3 px-4 py-3 rounded-xl border ${callout.bg} ${callout.border} ${callout.text} group/callout relative shadow-sm`}
      data-callout-type={calloutType}
      data-callout-icon={customIcon || undefined}
      contentEditable={false}
    >
      {customIcon ? (
        <span
          className="w-5 h-5 shrink-0 mt-0.5 inline-flex items-center justify-center text-base leading-none select-none"
          data-testid="callout-custom-icon"
          aria-hidden="true"
        >
          {customIcon}
        </span>
      ) : (
        <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${callout.iconColor}`} />
      )}
      <EditableContent
        id={`editor-block-${block.id}`}
        className="flex-1 outline-none min-w-[10px] text-[15px] leading-[1.7]"
        content={block.content || ''}
        placeholder="Callout message..."
        onKeyDown={(e: any) => {
          e.stopPropagation();
          onKeyDown?.(e);
        }}
        onInput={onInput}
        onFocus={onFocus}
      />
      <div className="absolute end-2 top-2 opacity-0 group-hover/callout:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity flex gap-0.5 bg-white/90 dark:bg-black/60 p-0.5 rounded-md backdrop-blur-sm shadow-sm">
        {CALLOUT_TYPES.map((c) => (
          <button
            tabIndex={0}
            key={c.id}
            type="button"
            onClick={() =>
              onUpdate({
                props: { ...block.props, type: c.id, icon: undefined },
                calloutIcon: undefined,
                calloutColor: undefined,
              } as any)
            }
            className={`p-1 rounded-sm transition-all ${calloutType === c.id ? 'bg-slate-200 dark:bg-slate-700 shadow-sm' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            title={c.label}
            aria-pressed={calloutType === c.id}
          >
            <c.icon className={`w-3 h-3 ${c.iconColor}`} />
          </button>
        ))}
      </div>
    </div>
  );
};

/**
 * Toggle Block with collapsible content
 */
export const ToggleBlock = ({
  block,
  onUpdate,
  onFocus,
  onKeyDown,
  onInput,
}: BlockComponentProps) => {
  const isOpen = block.props?.isOpen !== false;
  const body = typeof block.props?.body === 'string' ? block.props.body : '';

  return (
    <div className="py-1.5">
      <div className="flex items-center gap-2 group/toggle">
        <button
          tabIndex={0}
          type="button"
          aria-label={isOpen ? 'Collapse toggle' : 'Expand toggle'}
          aria-expanded={isOpen}
          className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md text-slate-500 dark:text-slate-400 transition-all"
          onClick={() => onUpdate({ props: { ...block.props, isOpen: !isOpen } })}
          contentEditable={false}
        >
          <ChevronRightIcon
            className={`w-4 h-4 transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
          />
        </button>
        <EditableContent
          id={`editor-block-${block.id}`}
          className="flex-1 outline-none font-semibold text-[15px] text-slate-800 dark:text-slate-200"
          content={block.content || ''}
          placeholder="Toggle title..."
          onKeyDown={(e: any) => {
            e.stopPropagation();
            onKeyDown?.(e);
          }}
          onInput={onInput}
          onFocus={onFocus}
        />
      </div>
      {isOpen && (
        <div
          className="ps-7 mt-2 border-s-2 border-slate-200 dark:border-slate-700/50 ms-2"
          contentEditable={false}
        >
          <textarea
            aria-label="Toggle content"
            className="w-full text-[15px] leading-[1.7] text-slate-700 dark:text-slate-300 bg-transparent border-none p-0 focus:ring-0 resize-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
            value={body}
            onChange={(e) => onUpdate({ props: { ...block.props, body: e.target.value } })}
            placeholder="Hidden content..."
            rows={Math.max(1, body.split('\n').length)}
          />
        </div>
      )}
    </div>
  );
};

function escapeHtml(text: string) {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#x27;',
  };
  return text.replace(/[&<>"']/g, (char) => map[char] ?? char);
}

function renderMath(expr: string) {
  if (!expr) return '';
  const escaped = escapeHtml(expr);
  return escaped
    .replace(/\^(\{[^}]+\}|\w)/g, '<sup>$1</sup>')
    .replace(/_(\{[^}]+\}|\w)/g, '<sub>$1</sub>')
    .replace(
      /\\frac\{([^}]+)\}\{([^}]+)\}/g,
      '<span class="inline-flex flex-col items-center"><span class="border-b border-current px-1">$1</span><span class="px-1">$2</span></span>',
    )
    .replace(/\\sqrt\{([^}]+)\}/g, '√<span class="border-t border-current px-0.5">$1</span>')
    .replace(/\\sum/g, '∑')
    .replace(/\\prod/g, '∏')
    .replace(/\\int/g, '∫')
    .replace(/\\infty/g, '∞')
    .replace(/\\pi/g, 'π')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\pm/g, '±')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\{|\}/g, '');
}

/**
 * Math Block with LaTeX-like syntax
 */
export const MathBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const [isEditing, setIsEditing] = useState(!block.content);

  const renderedMath = React.useMemo(() => renderMath(block.content || ''), [block.content]);

  if (isEditing) {
    return (
      <div
        className="my-3 p-3 bg-gradient-to-r from-indigo-50 to-purple-50 dark:from-indigo-900/20 dark:to-purple-900/20 rounded-xl border border-indigo-200/50 dark:border-indigo-800/50 shadow-sm"
        contentEditable={false}
      >
        <div className="flex items-center gap-2 mb-2">
          <CalculatorIcon className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
          <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            Math Equation
          </span>
        </div>
        <input
          className="w-full px-3 py-2 bg-white dark:bg-slate-900 rounded-md border border-indigo-200 dark:border-indigo-700 font-mono text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
          placeholder="x^2 + y^2 = z^2"
          value={block.content || ''}
          onChange={(e) => onUpdate({ content: e.target.value })}
          onBlur={() => block.content && setIsEditing(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              setIsEditing(false);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="my-3 p-5 bg-gradient-to-r from-slate-50/80 to-slate-100/80 dark:from-slate-800/30 dark:to-slate-900/30 rounded-xl border border-slate-200/50 dark:border-slate-700/50 cursor-pointer hover:border-indigo-400/50 dark:hover:border-indigo-600/50 transition-all hover:shadow-md group/math"
      onClick={() => setIsEditing(true)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setIsEditing(true);
        }
      }}
      aria-label="Edit equation"
      contentEditable={false}
    >
      <div
        className="text-2xl font-serif text-center text-slate-800 dark:text-slate-100"
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(renderedMath, true) }}
      />
    </div>
  );
};
