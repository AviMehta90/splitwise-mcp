-- Backend-only operations. Browser JWTs cannot execute this API or read Vault.
create table app_private.connection_secrets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  secret_id uuid not null unique references vault.secrets(id)
);
alter table app_private.connection_secrets enable row level security;
create table app_private.agent_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 64),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  prefix text not null,
  scope text not null default 'splitwise:read' check (scope = 'splitwise:read'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz
);
create index agent_tokens_user_idx on app_private.agent_tokens(user_id);
alter table app_private.agent_tokens enable row level security;
create table app_private.gateway_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  bucket timestamptz not null,
  requests integer not null
);
alter table app_private.gateway_limits enable row level security;
revoke all on app_private.connection_secrets, app_private.agent_tokens, app_private.gateway_limits from public, anon, authenticated;

-- A deleted account must not leave an orphaned encrypted API key behind.
create function app_private.delete_connection_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from vault.secrets where id = old.secret_id;
  return old;
end;
$$;
revoke all on function app_private.delete_connection_secret() from public, anon, authenticated;
create trigger delete_connection_secret after delete on app_private.connection_secrets
for each row execute function app_private.delete_connection_secret();

create function app_private.gateway_action(
  action text, p_user_id uuid, p_session_id uuid default null,
  p_token_hash text default null, p_data jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
  token_id uuid;
  secret_id uuid;
  secret_value text;
  n integer;
  items jsonb;
  inserted_token app_private.agent_tokens;
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise insufficient_privilege using message = 'Backend access required';
  end if;
  if p_token_hash is not null then
    if action not in ('limit','secret','audit') then
      raise insufficient_privilege using message = 'Console session required';
    end if;
    select t.user_id, t.id into actor, token_id from app_private.agent_tokens t
    where t.token_hash = p_token_hash and t.revoked_at is null and t.expires_at > now();
    if actor is null then return jsonb_build_object('authorized', false); end if;
  else
    actor := p_user_id;
    if actor is null or p_session_id is null or not exists (
      select 1 from auth.sessions s where s.id = p_session_id and s.user_id = actor
      and (s.not_after is null or s.not_after > now())
    ) then return jsonb_build_object('authorized', false); end if;
  end if;
  if not exists (select 1 from auth.users u where u.id = actor
    and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false)
    and (u.banned_until is null or u.banned_until <= now())) then
    return jsonb_build_object('authorized', false);
  end if;

  if action = 'limit' then
    insert into app_private.gateway_limits as l (user_id,bucket,requests)
    values (actor,date_trunc('minute',now()),1)
    on conflict(user_id) do update set
      requests = case when l.bucket = excluded.bucket then l.requests+1 else 1 end,
      bucket = excluded.bucket returning requests into n;
    return jsonb_build_object('authorized',true,'limited',n > 60);
  elsif action = 'status' then
    select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'prefix',t.prefix,
      'scope',t.scope,'created_at',t.created_at,'expires_at',t.expires_at,
      'revoked_at',t.revoked_at,'last_used_at',t.last_used_at) order by t.created_at desc),'[]') into items
    from (select * from app_private.agent_tokens where user_id=actor order by created_at desc limit 50) t;
    return jsonb_build_object('authorized',true,'connected',exists (
      select 1 from app_private.connection_secrets where user_id=actor),'tokens',items);
  elsif action = 'save_key' then
    secret_value := p_data->>'api_key';
    if secret_value is null or length(secret_value) not between 16 and 4096 then
      raise invalid_parameter_value using message='Invalid key';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
    select c.secret_id into secret_id from app_private.connection_secrets c where c.user_id=actor;
    if secret_id is null then
      secret_id := vault.create_secret(secret_value);
      insert into app_private.connection_secrets values (actor,secret_id);
    else
      perform vault.update_secret(secret_id,secret_value);
    end if;
    insert into public.splitwise_connections(user_id,status,connected_at,updated_at)
      values(actor,'connected',now(),now()) on conflict(user_id)
      do update set status='connected',connected_at=now(),updated_at=now();
    insert into public.account_activity(user_id,event_type,outcome) values(actor,'splitwise.connected','success');
  elsif action = 'disconnect' then
    perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
    delete from app_private.connection_secrets where user_id=actor;
    update app_private.agent_tokens set revoked_at=now() where user_id=actor and revoked_at is null;
    update public.splitwise_connections set status='disconnected',connected_at=null,updated_at=now() where user_id=actor;
    insert into public.account_activity(user_id,event_type,outcome) values(actor,'splitwise.disconnected','success');
  elsif action = 'create_token' then
    perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
    if not exists (select 1 from app_private.connection_secrets where user_id=actor) then
      raise invalid_parameter_value using message='Connect Splitwise first';
    end if;
    if (select count(*) from app_private.agent_tokens where user_id=actor and revoked_at is null and expires_at>now()) >= 10 then
      raise invalid_parameter_value using message='Revoke an existing token first';
    end if;
    n := (p_data->>'days')::integer;
    if n is null or n not between 1 and 90 or length(trim(p_data->>'name')) not between 1 and 64 then
      raise invalid_parameter_value using message='Invalid token settings';
    end if;
    insert into app_private.agent_tokens(user_id,name,token_hash,prefix,expires_at)
    values(actor,trim(p_data->>'name'),p_data->>'hash',left(p_data->>'prefix',16),now()+make_interval(days=>n))
    returning * into inserted_token;
    insert into public.account_activity(user_id,event_type,outcome) values(actor,'token.created','success');
    return jsonb_build_object('authorized',true,'id',inserted_token.id,'expires_at',inserted_token.expires_at);
  elsif action = 'revoke_token' then
    update app_private.agent_tokens set revoked_at=coalesce(revoked_at,now()) where user_id=actor and id=(p_data->>'id')::uuid;
    if not found then raise invalid_parameter_value using message='Token not found'; end if;
    insert into public.account_activity(user_id,event_type,outcome) values(actor,'token.revoked','success');
  elsif action = 'secret' then
    select v.decrypted_secret into secret_value from app_private.connection_secrets c
    join vault.decrypted_secrets v on v.id=c.secret_id where c.user_id=actor;
    if token_id is not null then
      update app_private.agent_tokens set last_used_at=now() where id=token_id;
    end if;
    return jsonb_build_object('authorized',true,'api_key',secret_value);
  elsif action = 'audit' then
    if (p_data->>'event') not in ('mcp.initialize','mcp.tools_list','mcp.get_current_user','mcp.get_friends',
      'mcp.get_groups','mcp.get_expense','mcp.get_expenses','splitwise.validation')
      or (p_data->>'outcome') not in ('success','error','denied') then
      raise invalid_parameter_value using message='Invalid event';
    end if;
    insert into public.account_activity(user_id,event_type,outcome) values(actor,p_data->>'event',p_data->>'outcome');
  else
    raise invalid_parameter_value using message='Unknown operation';
  end if;
  return jsonb_build_object('authorized',true);
end;
$$;
revoke all on function app_private.gateway_action(text,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant usage on schema app_private to service_role;
grant execute on function app_private.gateway_action(text,uuid,uuid,text,jsonb) to service_role;
create function public.gateway_action(action text,p_user_id uuid,p_session_id uuid default null,
  p_token_hash text default null,p_data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$
  select app_private.gateway_action(action,p_user_id,p_session_id,p_token_hash,p_data);
$$;
revoke all on function public.gateway_action(text,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.gateway_action(text,uuid,uuid,text,jsonb) to service_role;
