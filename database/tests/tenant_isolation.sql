begin;
insert into auth.users (id, email) values
('00000000-0000-4000-8000-000000000101','rls-a@example.invalid'),
('00000000-0000-4000-8000-000000000102','rls-b@example.invalid');
insert into public.splitwise_connections(user_id,status) values
('00000000-0000-4000-8000-000000000101','connected'),
('00000000-0000-4000-8000-000000000102','disconnected');
insert into public.account_activity(user_id,event_type,outcome) values
('00000000-0000-4000-8000-000000000101','rls_test','success'),
('00000000-0000-4000-8000-000000000102','rls_test','success');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
do $$ begin
if (select count(*) from public.splitwise_connections) <> 1 then raise exception 'connection isolation failed'; end if;
if exists(select 1 from public.splitwise_connections where user_id='00000000-0000-4000-8000-000000000102') then raise exception 'cross user read'; end if;
if (select count(*) from public.account_activity) <> 1 then raise exception 'activity isolation failed'; end if;
begin insert into public.account_activity(user_id,event_type,outcome) values ('00000000-0000-4000-8000-000000000101','forged','success'); raise exception 'user write allowed'; exception when insufficient_privilege then null; end;
end $$;
select 'tenant isolation and write denial passed' as result;
rollback;