-- Keys are campaign-scoped. Only SHA-256 digests are retained.
create table public.campaign_api_keys (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.campaigns(id),
 name text not null check(length(name) between 1 and 80),
 key_hash text not null unique check(length(key_hash)=64),
 key_prefix text not null,
 created_by uuid not null references app_auth.users(id),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 last_used_at timestamptz,
 check(expires_at>created_at)
);
create index campaign_api_keys_campaign on public.campaign_api_keys(campaign_id);
revoke all on public.campaign_api_keys from public;
do $$ declare r text; begin
 foreach r in array array['anon','authenticated','service_role'] loop
  if exists(select 1 from pg_roles where rolname=r) then
   execute format('revoke all on public.campaign_api_keys from %I',r);
  end if;
 end loop;
end $$;
