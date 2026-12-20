-- Migration: 20261220204049_pro_plan_language_copy.sql
-- Created by `npm run new-migration -- pro_plan_language_copy`

-- Pro has Go and Java reference solutions across the library but TypeScript on
-- only a few problems, so the Pro description stops promising TypeScript
-- solutions. Only the previous default is replaced: wording an operator wrote
-- in the admin catalog stays.

UPDATE billing.plans
SET description = 'Your progress, notes, drafts, and plans saved to your account on every device, plus Go and Java solutions, Debug Trace, Game Dojos, curated practice plans, timed mock assessments, printable study packs, Mid/Senior company loops, Depth Rooms, hosted code runs, AI coaching, more live Canvas boards and scheduling links, and managed AI Apply.',
    updated_at = now()
WHERE id = 'pro'
  AND description = 'Your progress, notes, drafts, and plans saved to your account on every device, plus Go, Java, and TypeScript solutions, Debug Trace, Game Dojos, curated practice plans, timed mock assessments, printable study packs, Mid/Senior company loops, Depth Rooms, hosted code runs, AI coaching, more live Canvas boards and scheduling links, and managed AI Apply.';

UPDATE public.plan_catalog
SET description = 'Your progress, notes, drafts, and plans saved to your account on every device, plus Go and Java solutions, Debug Trace, Game Dojos, curated practice plans, timed mock assessments, printable study packs, Mid/Senior company loops, Depth Rooms, hosted code runs, AI coaching, more live Canvas boards and scheduling links, and managed AI Apply.',
    updated_at = now()
WHERE id = 'pro'
  AND description = 'Your progress, notes, drafts, and plans saved to your account on every device, plus Go, Java, and TypeScript solutions, Debug Trace, Game Dojos, curated practice plans, timed mock assessments, printable study packs, Mid/Senior company loops, Depth Rooms, hosted code runs, AI coaching, more live Canvas boards and scheduling links, and managed AI Apply.';
