-- Hosted PostgreSQL (including Supabase) can pre-grant API roles privileges on
-- new public tables. Direct-pg mode must not expose application data that way.
do $$
declare api_role text; t text; f text;
begin
 foreach api_role in array array['anon','authenticated','service_role'] loop
  if exists(select 1 from pg_roles where rolname=api_role) then
   foreach t in array array['organizations','memberships','campaigns','submissions','coupons','draws','draw_entries','winners','webhook_endpoints','deliveries','audit_events','rate_limits','coupon_assets','ayarin_migrations'] loop
    if to_regclass('public.'||t) is not null then
     execute format('revoke all on table public.%I from %I',t,api_role);
    end if;
   end loop;
   execute format('revoke all on schema app_auth from %I',api_role);
   execute format('revoke all on all tables in schema app_auth from %I',api_role);
   foreach f in array array['bootstrap_workspace(text,uuid)','check_rate(text,integer,integer)','issue_entry(uuid,uuid,text,jsonb,integer)','transition_campaign(uuid,uuid,text)','run_draw(uuid,uuid,text)','revoke_coupon(uuid,uuid,text)','claim_jobs(integer)','submit_claim(text,jsonb)'] loop
    execute 'revoke all on function public.'||f||' from '||quote_ident(api_role);
   end loop;
  end if;
 end loop;
end $$;
