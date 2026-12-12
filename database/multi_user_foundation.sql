-- Initial multi-user metadata. Credentials and token values are intentionally excluded.
create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

create table public.splitwise_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'disconnected' check (status in ('disconnected','connected','error')),
  connected_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.splitwise_connections enable row level security;
revoke all on public.splitwise_connections from public, anon, authenticated;
grant select on public.splitwise_connections to authenticated;
grant select, insert, update, delete on public.splitwise_connections to service_role;
create policy connections_select_own on public.splitwise_connections for select to authenticated
  using ((select auth.uid()) = user_id);

create table public.account_activity (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  outcome text not null check (outcome in ('success','denied','error')),
  occurred_at timestamptz not null default now()
);
create index account_activity_user_time_idx on public.account_activity(user_id, occurred_at desc);
alter table public.account_activity enable row level security;
revoke all on public.account_activity from public, anon, authenticated;
grant select on public.account_activity to authenticated;
grant select, insert on public.account_activity to service_role;
grant usage, select on sequence public.account_activity_id_seq to service_role;
create policy activity_select_own on public.account_activity for select to authenticated
  using ((select auth.uid()) = user_id);

-- Administrative membership is server-controlled. No browser role can access it.
create table app_private.admin_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table app_private.admin_members enable row level security;
revoke all on app_private.admin_members from public, anon, authenticated;
