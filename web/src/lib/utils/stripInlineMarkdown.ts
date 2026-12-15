/**
 * Drop inline markdown from text that a surface prints as plain strings.
 * Problem briefs carry a little authored markup (`**Serialize**:` in a
 * recipe); surfaces that do not render markdown showed the asterisks.
 * Code spans stay (`nums[i]` reads fine as written) and `snake_case` is left
 * alone — only a whole `__word__` run counts as bold.
 */
export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/(^|[^\w])__([^_]+?)__(?=[^\w]|$)/g, '$1$2')
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)]*\)/g, '$1');
}
