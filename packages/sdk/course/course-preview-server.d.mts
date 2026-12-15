export function isMainModule(importMetaUrl: string): boolean;
export function validateHtmlLinks(pages: Map<string, string | Buffer>): void;
export function writePreviewPages(root: string, pages: Map<string, string | Buffer>): string;
export function servePreviewPages(
  pages: Map<string, string | Buffer>,
  options?: { label?: string },
): unknown;
