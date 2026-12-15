const developmentWorkerHosts = new Set(['learn-dev.linearbits.com', 'api-dev.linearbits.com']);

export function assertDirectDevelopmentQaOrigin(url, variable) {
  if (developmentWorkerHosts.has(url.hostname)) {
    throw new Error(
      `${variable} uses the Cloudflare development Worker. Use the development service's direct origin for automated QA.`,
    );
  }
  return url;
}
