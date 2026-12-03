-- Immutable, normalized logo assets shared by campaign and coupon snapshots.
create table public.brand_logos (
 id uuid primary key default gen_random_uuid(),
 org_id uuid not null references public.organizations(id),
 png bytea not null check(octet_length(png) between 1 and 524288),
 created_at timestamptz not null default now()
);
create index brand_logos_org on public.brand_logos(org_id);
revoke all on public.brand_logos from public;
do $$ declare r text; begin
 foreach r in array array['anon','authenticated','service_role'] loop
  if exists(select 1 from pg_roles where rolname=r) then
   execute format('revoke all on public.brand_logos from %I',r);
  end if;
 end loop;
end $$;
