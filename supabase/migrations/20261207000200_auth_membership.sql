-- Membership and administrative grants must belong to an actual Auth identity.
alter table public.business_members
  add constraint business_members_auth_user_fk foreign key (user_id) references auth.users (id) on delete cascade;
alter table public.platform_admins
  add constraint platform_admins_auth_user_fk foreign key (user_id) references auth.users (id) on delete cascade;
