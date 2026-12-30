-- Who may do what in the admin once the store is on. "owner" can do everything,
-- as every account could until now. "staff" can only move orders along.
-- Read only while SHOP_ENABLED=true, so it can be applied before or after the code.

alter table easytive.admin_users
  add column access text not null default 'owner' check (access in ('owner', 'staff'));
