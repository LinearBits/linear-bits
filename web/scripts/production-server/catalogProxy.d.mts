import type { IncomingMessage, ServerResponse } from 'node:http';

export const PUBLISHED_CATALOG_ORIGIN: string;

export function catalogUpstreamOrigin(
  env?: NodeJS.ProcessEnv,
  options?: { allowedPublicOrigin?: string },
): URL | null;
export function catalogResponseNeedsSandbox(contentType: string | undefined): boolean;
export function isCatalogProxyPath(pathname: string): boolean;
export function proxyCatalogRequest(
  request: IncomingMessage,
  response: ServerResponse,
  env?: NodeJS.ProcessEnv,
  options?: { onUpstreamMiss?: () => void; allowedPublicOrigin?: string },
): boolean;
export function relayShippedCatalog(
  request: IncomingMessage,
  response: ServerResponse,
  port: number,
  env?: NodeJS.ProcessEnv,
): void;
