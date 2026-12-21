# People across Learn, Jobs and the ERP

`backend/internal/domains/identity/people` reads one person across the three products without owning
a table; the boundary is in
[the architecture](../../../../../docs/ARCHITECTURE.md#people-and-hiring-across-learn-jobs-and-the-erp). Hiring between
Jobs and the ERP is in [the ERP bridge README](../../enterprise/erpbridge/README.md#hiring).

- `GET /api/people/me` is the signed-in member's presence: Learn enrollments, completions and live
  credentials; Jobs résumés, first-party applications and hiring teams (with whether each is linked
  to the ERP); and the ERP workspaces their verified email opens, with role, companies and the
  employee and customer records their account there is linked to (`erp.Runtime.WorkspacePresenceForEmail`,
  one batched read for the records). A product that is off reports `null`; ERP is left out of an
  impersonated or suspended session. Learn shows it on the profile's Account tab
  (`web/src/surfaces/account/profile/YourWorkspacesSection.tsx`).
- The staff People directory (`GET /api/admin/people?q=&cursor=`, `GET /api/admin/people/{profileId}`,
  console module **People** under Customers) is a `httproute.Staff` route that needs the Users grant.
  A page of profiles is joined in one read each to Jobs memberships and to ERP accounts
  (`erp.Runtime.AccountsForPeople`: by `pad_profile_id`, else an unlinked account under the verified
  email). ERP data appears only for the owner or an `erp-platform` grant, as on the console's account
  view; staff see how many applications a member sent, never where. A search and every detail read
  are written to `kernel.audit_logs`.
- An ERP employee or customer created with the email of a LinearBits member's account in the same
  workspace is linked to it both ways (`employees.user_id`/`users.employee_id`,
  `customers.user_id`/`users.customer_id`) by triggers, whatever creates the record; existing links
  are kept and nothing links across workspaces.
