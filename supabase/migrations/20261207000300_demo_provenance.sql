-- New operational records are real by default. The disposable fixture explicitly marks its own rows.
alter table public.businesses add column is_demo boolean not null default false;
alter table public.business_members add column is_demo boolean not null default false;
alter table public.venues add column is_demo boolean not null default false;
alter table public.staff_venues add column is_demo boolean not null default false;
alter table public.resources add column is_demo boolean not null default false;
alter table public.opening_hours add column is_demo boolean not null default false;
alter table public.price_rules add column is_demo boolean not null default false;
alter table public.platform_admins add column is_demo boolean not null default false;
