begin;
insert into auth.users(id,email,email_confirmed_at) values
('00000000-0000-4000-8000-000000000201','admin-test@example.invalid',now()),
('00000000-0000-4000-8000-000000000202','member-test@example.invalid',now());
insert into auth.sessions(id,user_id) values
('00000000-0000-4000-8000-000000000211','00000000-0000-4000-8000-000000000201'),
('00000000-0000-4000-8000-000000000212','00000000-0000-4000-8000-000000000202');
insert into app_private.admin_members(user_id) values ('00000000-0000-4000-8000-000000000201');
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000202","session_id":"00000000-0000-4000-8000-000000000212","user_metadata":{"role":"admin"}}',true);
set local role authenticated;
do $$ begin
if (public.admin_overview()->>'authorized')::boolean then raise exception 'member elevated'; end if;
begin perform * from app_private.admin_members; raise exception 'membership leaked'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000201","session_id":"00000000-0000-4000-8000-000000000211"}',true);
set local role authenticated;
do $$ begin if not (public.admin_overview()->>'authorized')::boolean then raise exception 'admin rejected'; end if; end $$;
reset role;
delete from app_private.admin_members where user_id='00000000-0000-4000-8000-000000000201';
set local role authenticated;
do $$ begin if (public.admin_overview()->>'authorized')::boolean then raise exception 'revoked membership accepted'; end if; end $$;
reset role;
insert into app_private.admin_members(user_id) values ('00000000-0000-4000-8000-000000000201');
delete from auth.sessions where id='00000000-0000-4000-8000-000000000211';
set local role authenticated;
do $$ begin if (public.admin_overview()->>'authorized')::boolean then raise exception 'revoked session accepted'; end if; end $$;
reset role;
do $$ begin
if has_function_privilege('anon','public.admin_overview(integer)','EXECUTE') then raise exception 'anonymous execute'; end if;
if (select count(*) from app_private.admin_access_log where actor_id in ('00000000-0000-4000-8000-000000000201','00000000-0000-4000-8000-000000000202'))<>3 then raise exception 'access audit missing'; end if;
end $$;
select 'admin, member, revoked role, revoked session and audit checks passed' as result;
rollback;