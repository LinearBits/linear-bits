/**
 * Every problem that ships as a public statement page, with the brief the
 * page renders. Shared by the SEO shell generator and the social-card
 * generator so the two can never disagree about which `/learn/problems/{id}`
 * routes exist.
 *
 * Built from the authoring catalog — the full library — because
 * `staticCatalog` carries only the free set. The live page resolves the same
 * rows through `publicStatementFor`, so title, course link and statement match
 * the shell.
 */
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { canonicalItemId } from '@/content/catalog';
import { publicBriefIn } from '@/content/readTierPublicBriefLookup';
import { READ_TIER_PUBLIC_BRIEFS } from '@/content/_generated/readTierPublicBriefs';
import type { ReadTierPublicBrief } from '@/content/readTierPublicBriefContract';
import {
  isPublicStatementItem,
  publicStatementFor,
} from '@/surfaces/learning/learn/public-problems/publicStatement';
import type { PublicStatement } from '@/surfaces/learning/learn/public-problems/publicProblemsSeo';

export type PublishedStatement = Readonly<{
  statement: PublicStatement;
  brief: ReadTierPublicBrief;
}>;

export const PUBLIC_STATEMENTS: readonly PublishedStatement[] = authoringCatalog.items
  .filter((item) => isPublicStatementItem(item) && canonicalItemId(item.id) === item.id)
  .flatMap((item) => {
    const brief = publicBriefIn(READ_TIER_PUBLIC_BRIEFS, item);
    const statement = publicStatementFor(authoringCatalog, item, brief);
    return statement && brief ? [{ statement, brief }] : [];
  });
