import { publicAppUrl } from '@linearbits/shared/api/config';
import {
  articleNode,
  breadcrumbNode,
  itemListNode,
  webPageNode,
  type JsonLdNode,
} from '@/lib/seo/structuredData';

interface ArticleStudioSeoArticle {
  path: string;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  datePublished: string;
  category: string;
  series?: string;
}

interface ArticleStudioSeoItem {
  path: string;
  title: string;
  description: string;
}

export function articleStudioStructuredData(
  rootPath: string,
  shelfDescription: string,
  article: ArticleStudioSeoArticle | null,
  items: readonly ArticleStudioSeoItem[],
): readonly JsonLdNode[] {
  const origin = publicAppUrl();
  if (article) {
    const breadcrumb = [
      { name: 'Articles Studio', path: rootPath },
      { name: article.title, path: article.path },
    ];
    return [
      webPageNode(origin, {
        path: article.path,
        name: article.title,
        description: article.description,
        breadcrumb,
      }),
      breadcrumbNode(origin, article.path, breadcrumb),
      articleNode(origin, {
        ...article,
        imageWidth: 1280,
        imageHeight: 720,
      }),
    ];
  }
  const breadcrumb = [{ name: 'Articles Studio', path: rootPath }];
  return [
    webPageNode(origin, {
      path: rootPath,
      name: 'Articles Studio',
      description: shelfDescription,
      breadcrumb,
    }),
    breadcrumbNode(origin, rootPath, breadcrumb),
    itemListNode(
      origin,
      rootPath,
      'Research Articles & Guides',
      items.map((item) => ({
        name: item.title,
        path: item.path,
        description: item.description,
      })),
    ),
  ];
}
