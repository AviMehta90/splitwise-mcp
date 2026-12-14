begin;
insert into auth.users(id,email,email_confirmed_at) values
('00000000-0000-4000-8000-000000000301','gateway-a@example.invalid',now()),
('00000000-0000-4000-8000-000000000302','gateway-b@example.invalid',now());
insert into auth.sessions(id,user_id) values
('00000000-0000-4000-8000-000000000311','00000000-0000-4000-8000-000000000301'),
('00000000-0000-4000-8000-000000000312','00000000-0000-4000-8000-000000000302');
select set_config('request.jwt.claims','{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000301"}',true);
set local role authenticated;
do $$ begin
  begin perform public.gateway_action('secret','00000000-0000-4000-8000-000000000301'); raise exception 'browser RPC privilege leak'; exception when insufficient_privilege then null; end;
  begin perform * from app_private.connection_secrets; raise exception 'secret mapping exposed'; exception when insufficient_privilege then null; end;
  begin perform * from app_private.agent_tokens; raise exception 'token hashes exposed'; exception when insufficient_privilege then null; end;
  begin perform * from vault.decrypted_secrets; raise exception 'vault exposed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claims','{"role":"service_role"}',true);
set local role service_role;
do $$ declare
  a uuid := '00000000-0000-4000-8000-000000000301'; b uuid := '00000000-0000-4000-8000-000000000302';
  sa uuid := '00000000-0000-4000-8000-000000000311'; sb uuid := '00000000-0000-4000-8000-000000000312';
  tid text; result jsonb;
begin
  if (public.gateway_action('secret',a,sb)->>'authorized')::boolean then raise exception 'cross-account session accepted'; end if;
  perform public.gateway_action('save_key',a,sa,null,'{"api_key":"fixture-key-user-a"}');
  perform public.gateway_action('save_key',b,sb,null,'{"api_key":"fixture-key-user-b"}');
  if public.gateway_action('secret',a,sa)->>'api_key' <> 'fixture-key-user-a' then raise exception 'wrong user key'; end if;
  if public.gateway_action('secret',b,sb)->>'api_key' <> 'fixture-key-user-b' then raise exception 'wrong user key'; end if;
  perform public.gateway_action('save_key',a,sa,null,'{"api_key":"fixture-key-user-a-replaced"}');
  if public.gateway_action('secret',a,sa)->>'api_key' <> 'fixture-key-user-a-replaced' then raise exception 'rotation failed'; end if;
  result := public.gateway_action('create_token',a,sa,null,jsonb_build_object('name','Test agent','days',1,'hash',repeat('a',64),'prefix','smcp_fixture'));
  tid := result->>'id';
  if public.gateway_action('secret',null,null,repeat('a',64))->>'api_key' <> 'fixture-key-user-a-replaced' then raise exception 'token tenant mismatch'; end if;
  begin perform public.gateway_action('status',null,null,repeat('a',64)); raise exception 'agent got management access'; exception when insufficient_privilege then null; end;
  begin perform public.gateway_action('revoke_token',b,sb,null,jsonb_build_object('id',tid)); raise exception 'cross-account revocation'; exception when invalid_parameter_value then null; end;
  result := public.gateway_action('status',b,sb);
  if jsonb_array_length(result->'tokens')<>0 then raise exception 'other user token visible'; end if;
  perform public.gateway_action('revoke_token',a,sa,null,jsonb_build_object('id',tid));
  if (public.gateway_action('secret',null,null,repeat('a',64))->>'authorized')::boolean then raise exception 'revoked token accepted'; end if;
  perform public.gateway_action('create_token',a,sa,null,jsonb_build_object('name','Disconnect test','days',1,'hash',repeat('b',64),'prefix','smcp_fixture'));
  perform public.gateway_action('disconnect',a,sa);
  if (public.gateway_action('status',a,sa)->>'connected')::boolean then raise exception 'disconnect failed'; end if;
  if (public.gateway_action('secret',null,null,repeat('b',64))->>'authorized')::boolean then raise exception 'disconnect did not revoke'; end if;
end $$;
reset role;
do $$ begin
  if exists(select 1 from vault.decrypted_secrets where decrypted_secret like 'fixture-key-user-a%') then raise exception 'disconnected key left in vault'; end if;
  if has_function_privilege('anon','public.gateway_action(text,uuid,uuid,text,jsonb)','execute') then raise exception 'anonymous RPC exposed'; end if;
end $$;
delete from auth.sessions where id='00000000-0000-4000-8000-000000000312';
set local role service_role;
do $$ begin
  if (public.gateway_action('secret','00000000-0000-4000-8000-000000000302','00000000-0000-4000-8000-000000000312')->>'authorized')::boolean then raise exception 'revoked session accepted'; end if;
end $$;
reset role;
delete from auth.users where id='00000000-0000-4000-8000-000000000302';
do $$ begin
  if exists(select 1 from vault.decrypted_secrets where decrypted_secret='fixture-key-user-b') then raise exception 'deleted user orphaned key'; end if;
end $$;
select 'gateway tenant isolation, encrypted storage lifecycle, role grants and revocation checks passed' as result;
rollback;
