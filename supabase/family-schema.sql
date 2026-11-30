-- Family Home Planner: shared family profile
-- Run once in Supabase SQL Editor. No personal data is embedded here.
begin;
create table if not exists public.families (
 id uuid primary key default gen_random_uuid(),
 name text not null default '우리 가족',
 created_at timestamptz not null default now()
);
create table if not exists public.family_access (
 family_id uuid not null references public.families(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 primary key(family_id,user_id)
);
create table if not exists public.family_profiles (
 family_id uuid primary key references public.families(id) on delete cascade,
 profile jsonb not null default '{}'::jsonb check(jsonb_typeof(profile)='object'),
 updated_at timestamptz not null default now()
);
alter table public.families enable row level security;
alter table public.family_access enable row level security;
alter table public.family_profiles enable row level security;
revoke all on public.families,public.family_access,public.family_profiles from anon,authenticated;
grant select on public.families,public.family_access to authenticated;
grant select,insert,update on public.family_profiles to authenticated;
drop policy if exists own_membership on public.family_access;
create policy own_membership on public.family_access for select to authenticated using(user_id=auth.uid());
drop policy if exists member_family on public.families;
create policy member_family on public.families for select to authenticated using(exists(select 1 from public.family_access a where a.family_id=families.id and a.user_id=auth.uid()));
drop policy if exists member_profile_read on public.family_profiles;
create policy member_profile_read on public.family_profiles for select to authenticated using(exists(select 1 from public.family_access a where a.family_id=family_profiles.family_id and a.user_id=auth.uid()));
drop policy if exists member_profile_insert on public.family_profiles;
create policy member_profile_insert on public.family_profiles for insert to authenticated with check(exists(select 1 from public.family_access a where a.family_id=family_profiles.family_id and a.user_id=auth.uid()));
drop policy if exists member_profile_update on public.family_profiles;
create policy member_profile_update on public.family_profiles for update to authenticated using(exists(select 1 from public.family_access a where a.family_id=family_profiles.family_id and a.user_id=auth.uid())) with check(exists(select 1 from public.family_access a where a.family_id=family_profiles.family_id and a.user_id=auth.uid()));
commit;
-- After execution, use the separate family-bootstrap.sql template to assign exactly your two accounts.
