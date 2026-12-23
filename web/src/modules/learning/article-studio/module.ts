import { FilePenLineIcon } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

/**
 * Articles Studio: long-form technical articles, interactive memory-room
 * scenes, and unified knowledge documents stored in `crm_ops.documents`.
 */
export default defineModule({
  id: 'article-studio',
  suite: 'kernel',
  title: 'Articles Studio',
  description: 'Write technical articles, track revisions and publish interactive guides.',
  icon: FilePenLineIcon,
  category: 'Learning',
  order: 84,
  scope: 'both',
  access: 'adminTier',
  featureFlag: 'articles',
  basePath: '/learn/articles',
  backendModules: [],
  requires: ['learn'],
  commands: [
    {
      id: 'learning-article-studio-open',
      title: 'Open Articles Studio',
      subtitle: 'Read and compose technical articles and visual guides',
      keywords: ['articles', 'studio', 'docs', 'knowledge', 'writing', 'composer'],
      icon: FilePenLineIcon,
      run: (host) => host.navigate('/learn/articles'),
    },
  ],
});
