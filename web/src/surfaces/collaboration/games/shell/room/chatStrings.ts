import { countLabel } from '@/lib/utils/plural';
import type { GameLocale } from '../locale';

/** The chat dock's unread badge in words, so it is heard as "3 unread messages", not "3". */
export function unreadLabel(locale: GameLocale, count: number): string {
  return locale === 'ar' ? `رسائل غير مقروءة: ${count}` : countLabel(count, 'unread message');
}
