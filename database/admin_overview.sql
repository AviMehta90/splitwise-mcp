create table app_private.admin_access_log (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null,
 outcome text not null check (outcome in ('allowed','denied')),
 occurred_at timestamptz not null default now()
);
create index admin_access_log_time_idx on app_private.admin_access_log(occurred_at desc);
create index admin_access_log_actor_idx on app_private.admin_access_log(actor_id);
alter table app_private.admin_access_log enable row level security;
revoke all on app_private.admin_access_log from public, anon, authenticated;

create function app_private.admin_overview(page_number integer default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 actor uuid := auth.uid();
 sid uuid := nullif(auth.jwt()->>'session_id','')::uuid;
 permitted boolean;
 accounts jsonb;
 activity jsonb;
 access_log jsonb;
 total bigint;
begin
 if actor is null or sid is null or not exists (
   select 1 from auth.sessions s join auth.users u on u.id=s.user_id
   where s.id=sid and s.user_id=actor and (s.not_after is null or s.not_after>now())
     and u.email_confirmed_at is not null and coalesce(u.is_anonymous,false)=false
     and (u.banned_until is null or u.banned_until<=now())
 ) then return jsonb_build_object('authorized',false); end if;
 select exists(select 1 from app_private.admin_members a where a.user_id=actor) into permitted;
 insert into app_private.admin_access_log(actor_id,outcome) values(actor,case when permitted then 'allowed' else 'denied' end);
 if not permitted then return jsonb_build_object('authorized',false); end if;
 if page_number is null or page_number<0 or page_number>1000 then raise exception 'Invalid page'; end if;
 select count(*) into total from auth.users;
 select coalesce(jsonb_agg(row_data),'[]'::jsonb) into accounts from (
   select u.id,u.email,u.created_at,u.last_sign_in_at,
     u.email_confirmed_at is not null as email_verified,
     exists(select 1 from app_private.admin_members a where a.user_id=u.id) as is_admin,
     coalesce(c.status,'disconnected') as splitwise_status
   from auth.users u left join public.splitwise_connections c on c.user_id=u.id
   order by u.created_at desc,u.id limit 25 offset (page_number*25)
 ) row_data;
 select coalesce(jsonb_agg(row_data),'[]'::jsonb) into activity from (
   select id,user_id,event_type,outcome,occurred_at from public.account_activity
   order by occurred_at desc,id desc limit 50
 ) row_data;
 select coalesce(jsonb_agg(row_data),'[]'::jsonb) into access_log from (
   select id,actor_id,outcome,occurred_at from app_private.admin_access_log
   order by occurred_at desc,id desc limit 50
 ) row_data;
 return jsonb_build_object('authorized',true,'account_count',total,'page',page_number,
 'page_size',25,'accounts',accounts,'activity',activity,'admin_access',access_log);
end $$;
revoke all on function app_private.admin_overview(integer) from public, anon;
grant usage on schema app_private to authenticated;
grant execute on function app_private.admin_overview(integer) to authenticated;

create function public.admin_overview(page_number integer default 0)
returns jsonb language sql security invoker set search_path = ''
as $$ select app_private.admin_overview(page_number) $$;
revoke all on function public.admin_overview(integer) from public, anon;
grant execute on function public.admin_overview(integer) to authenticated;
