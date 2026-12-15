import { isDeniedStatus } from '../../learnWorkflowAudit.lib.mjs';

export const step = {
  id: 'admin-youtube',
  label: 'admin Articles workspace and YouTube Studio private read-only delivery',
  needs: ['identities'],
  async run({ apiRequest }) {
    const summary = await apiRequest('admin', '/api/admin/youtube/summary');
    const data = summary.body;
    if (
      data?.available !== true ||
      !Number.isSafeInteger(data.problemExplanations) ||
      data.problemExplanations < 1 ||
      !Number.isSafeInteger(data.screenshots) ||
      data.screenshots < 0 ||
      !Array.isArray(data.episodes) ||
      data.episodes.length !== data.problemExplanations ||
      typeof data.updatedAt !== 'string'
    ) {
      throw new Error('admin YouTube Studio summary or private files are unavailable');
    }

    const shell = await apiRequest('admin', '/api/admin/youtube/studio/');
    if (
      !shell.response.headers.get('Content-Type')?.startsWith('text/html') ||
      !shell.response.headers.get('X-Robots-Tag')?.includes('noindex') ||
      !shell.text.includes('<title>LinearBits Studio')
    ) {
      throw new Error('admin YouTube Studio private HTML shell is invalid');
    }

    for (const role of ['free', 'pro']) {
      const denied = await apiRequest(role, '/api/admin/youtube/studio/', {
        expected: [401, 403],
      });
      if (!isDeniedStatus(denied.status)) {
        throw new Error(`${role} unexpectedly read YouTube Studio private files`);
      }
    }
    return 'studio summary and private HTML loaded; learners denied';
  },
};
