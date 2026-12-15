/**
 * Resolve the four sessions the audit runs as, and prove they are four
 * different things.
 *
 * This is the step every mutating scenario declares in `needs`: the admin and
 * Pro surfaces below change rows that belong to these profiles, so a run that
 * skipped this check could mutate a shared or mis-planned account and report it
 * as a pass. The resolved profiles are published on the context because later
 * steps address rows by id — `ctx.identities` is the only value a step hands
 * forward to another.
 */
export const step = {
  id: 'identities',
  label: 'public, Free, Pro, and owner session identities',
  needs: [],
  run: (ctx) => verifyWorkflowIdentities(ctx),
};

async function verifyWorkflowIdentities(ctx) {
  const { assertIdentity } = ctx;
  const [publicProfile, free, pro, admin] = await Promise.all([
    assertIdentity('public'),
    assertIdentity('free'),
    assertIdentity('pro'),
    assertIdentity('admin'),
  ]);
  if (publicProfile !== null) throw new Error('public identity is not anonymous');
  if (new Set([free.id, pro.id, admin.id]).size !== 3) {
    throw new Error('workflow profiles are not distinct');
  }
  const identities = { free, pro, admin };
  if (!identities.admin.is_admin && identities.admin.admin_role !== 'owner') {
    throw new Error('admin workflow credential is not an owner/full admin');
  }
  ctx.identities = identities;
}
