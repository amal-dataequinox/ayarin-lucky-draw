-- Ayarin: authoritative issuance and draws. All privileged RPCs are service-role only.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create table public.organizations(id uuid primary key default gen_random_uuid(),name text not null,created_at timestamptz not null default now());
create table public.memberships(org_id uuid not null references public.organizations(id),user_id uuid not null references auth.users(id),role text not null check(role in ('owner','manager','viewer')),primary key(org_id,user_id));
create table public.campaigns(
 id uuid primary key default gen_random_uuid(),org_id uuid not null references public.organizations(id),name text not null,slug text unique not null,
 description text not null default '',status text not null default 'draft' check(status in('draft','live','paused','closed','completed','cancelled')),
 starts_at timestamptz not null,ends_at timestamptz not null,timezone text not null default 'Asia/Kolkata',capacity integer not null check(capacity>0),issued_count integer not null default 0,
 per_person_limit integer not null default 1 check(per_person_limit between 1 and 100),coupons_per_entry integer not null default 1 check(coupons_per_entry between 1 and 20),
 prefix text not null,fields jsonb not null,template jsonb not null,terms text not null,form_version integer not null default 1,prize text not null,winner_count integer not null default 1 check(winner_count between 1 and 100),
 created_at timestamptz not null default now(),check(ends_at>starts_at),check(issued_count between 0 and capacity));
create table public.submissions(id uuid primary key default gen_random_uuid(),campaign_id uuid not null references public.campaigns(id),idempotency_key uuid not null,request_hash text not null,participant_email text not null,participant_name text not null,answers jsonb not null,form_version integer not null,form_snapshot jsonb not null,terms_snapshot text not null,consented_at timestamptz not null default now(),created_at timestamptz not null default now(),unique(campaign_id,idempotency_key));
create index submissions_identity on public.submissions(campaign_id,participant_email);
create table public.coupons(id uuid primary key default gen_random_uuid(),campaign_id uuid not null references public.campaigns(id),submission_id uuid not null references public.submissions(id),number text not null unique,token text not null unique default encode(extensions.gen_random_bytes(24),'hex'),status text not null default 'active' check(status in('active','revoked')),template jsonb not null,reason text,created_at timestamptz not null default now());
create index coupons_campaign on public.coupons(campaign_id,created_at desc);
create table public.draws(id uuid primary key default gen_random_uuid(),campaign_id uuid not null unique references public.campaigns(id),seed text not null,pool_hash text not null,pool_count integer not null,algorithm text not null default 'sha256-seeded-participant-ranking-v1',actor_id uuid references auth.users(id),created_at timestamptz not null default now());
create table public.draw_entries(draw_id uuid references public.draws(id),coupon_id uuid references public.coupons(id),score text not null,primary key(draw_id,coupon_id));
create table public.winners(id uuid primary key default gen_random_uuid(),draw_id uuid not null references public.draws(id),campaign_id uuid not null references public.campaigns(id),coupon_id uuid not null unique references public.coupons(id),rank integer not null,prize text not null,status text not null default 'selected' check(status in ('selected','claimed','fulfilled','rejected')),claim_token text not null unique default encode(extensions.gen_random_bytes(32),'hex'),claim_details jsonb,created_at timestamptz not null default now(),unique(draw_id,rank));
create table public.webhook_endpoints(id uuid primary key default gen_random_uuid(),campaign_id uuid not null unique references public.campaigns(id),url text not null,secret text not null,enabled boolean not null default true,created_at timestamptz not null default now());
create table public.deliveries(id uuid primary key default gen_random_uuid(),campaign_id uuid not null references public.campaigns(id),coupon_id uuid not null references public.coupons(id),endpoint_id uuid not null references public.webhook_endpoints(id),status text not null default 'pending' check(status in('pending','processing','delivered','failed')),attempts integer not null default 0,next_attempt_at timestamptz not null default now(),locked_at timestamptz,lease_token uuid,last_error text,created_at timestamptz not null default now(),unique(coupon_id,endpoint_id));
create index deliveries_due on public.deliveries(next_attempt_at) where status in('pending','processing');
create table public.audit_events(id uuid primary key default gen_random_uuid(),org_id uuid not null references public.organizations(id),actor_id uuid,action text not null,entity_id text not null,metadata jsonb not null default '{}',created_at timestamptz not null default now());
create index audit_org on public.audit_events(org_id,created_at desc);
create table public.rate_limits(key text primary key,count integer not null,expires_at timestamptz not null);

create function public.is_member(p_org uuid) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from memberships where org_id=p_org and user_id=auth.uid())$$;
revoke all on function public.is_member(uuid) from public; grant execute on function public.is_member(uuid) to authenticated;
-- No browser writes. Server handlers validate identity, role, schemas and transitions.
do $$ declare t text; begin foreach t in array array['organizations','memberships','campaigns','submissions','coupons','draws','draw_entries','winners','webhook_endpoints','deliveries','audit_events','rate_limits'] loop execute format('alter table public.%I enable row level security',t); execute format('revoke all on public.%I from anon, authenticated',t); end loop; end $$;
grant select on public.organizations,public.memberships,public.campaigns,public.submissions,public.coupons,public.draws,public.draw_entries,public.winners,public.deliveries,public.audit_events to authenticated;
create policy org_read on organizations for select to authenticated using(is_member(id));
create policy member_read on memberships for select to authenticated using(is_member(org_id));
create policy campaign_read on campaigns for select to authenticated using(is_member(org_id));
create policy submission_read on submissions for select to authenticated using(exists(select 1 from campaigns c where c.id=campaign_id and is_member(c.org_id)));
create policy coupon_read on coupons for select to authenticated using(exists(select 1 from campaigns c where c.id=campaign_id and is_member(c.org_id)));
create policy draw_read on draws for select to authenticated using(exists(select 1 from campaigns c where c.id=campaign_id and is_member(c.org_id)));
create policy draw_entry_read on draw_entries for select to authenticated using(exists(select 1 from draws d join campaigns c on c.id=d.campaign_id where d.id=draw_id and is_member(c.org_id)));
create policy winner_read on winners for select to authenticated using(exists(select 1 from campaigns c where c.id=campaign_id and is_member(c.org_id)));
create policy delivery_read on deliveries for select to authenticated using(exists(select 1 from campaigns c where c.id=campaign_id and is_member(c.org_id)));
create policy audit_read on audit_events for select to authenticated using(is_member(org_id));

create function public.bootstrap_workspace(p_name text) returns uuid language plpgsql security definer set search_path=public as $$
declare o uuid; begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select org_id into o from memberships where user_id=auth.uid() limit 1; if o is not null then return o; end if;
 if length(trim(p_name)) not between 2 and 100 then raise exception 'Invalid workspace name'; end if;
 insert into organizations(name) values(trim(p_name)) returning id into o;
 insert into memberships values(o,auth.uid(),'owner');
 return o; end $$;
revoke all on function public.bootstrap_workspace(text) from public; grant execute on function public.bootstrap_workspace(text) to authenticated;

create function public.check_rate(p_key text,p_limit integer,p_seconds integer) returns boolean language plpgsql security definer set search_path=public as $$
declare n integer; begin
 insert into rate_limits(key,count,expires_at) values(p_key,1,now()+make_interval(secs=>p_seconds)) on conflict(key) do update set count=case when rate_limits.expires_at<now() then 1 else rate_limits.count+1 end,expires_at=case when rate_limits.expires_at<now() then now()+make_interval(secs=>p_seconds) else rate_limits.expires_at end returning count into n;
 return n<=p_limit;
end $$;

create function public.issue_entry(p_campaign uuid,p_key uuid,p_hash text,p_answers jsonb,p_version integer) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare c campaigns; s submissions; cp coupons; result jsonb='[]'; i integer; em text; begin
 select * into c from campaigns where id=p_campaign for update;
 if not found then raise exception 'Campaign not found'; end if;
 select * into s from submissions where campaign_id=p_campaign and idempotency_key=p_key;
 if found then
  if s.request_hash<>p_hash then raise exception 'Idempotency key already used with different data'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'number',number,'token',token,'status',status)),'[]') into result from coupons where submission_id=s.id;
  return jsonb_build_object('coupons',result,'replayed',true);
 end if;
 if c.status<>'live' or now()<c.starts_at or now()>=c.ends_at then raise exception 'Campaign is not accepting entries'; end if;
 if c.form_version<>p_version then raise exception 'Form changed. Reload and try again'; end if;
 if c.issued_count+c.coupons_per_entry>c.capacity then raise exception 'Campaign capacity reached'; end if;
 em=lower(trim(p_answers->>'email'));
 if em is null or length(em)=0 or length(coalesce(p_answers->>'name',''))=0 then raise exception 'Name and email required'; end if;
 if (select count(*) from submissions where campaign_id=p_campaign and participant_email=em)>=c.per_person_limit then raise exception 'Entry limit reached for this email'; end if;
 insert into submissions(campaign_id,idempotency_key,request_hash,participant_email,participant_name,answers,form_version,form_snapshot,terms_snapshot) values(p_campaign,p_key,p_hash,em,p_answers->>'name',p_answers,c.form_version,c.fields,c.terms) returning * into s;
 for i in 1..c.coupons_per_entry loop
  loop
   begin
    insert into coupons(campaign_id,submission_id,number,template) values(p_campaign,s.id,c.prefix||'-'||upper(encode(gen_random_bytes(8),'hex')),c.template) returning * into cp;
    exit;
   exception when unique_violation then null; end;
  end loop;
  result=result||jsonb_build_array(jsonb_build_object('id',cp.id,'number',cp.number,'token',cp.token,'status',cp.status));
  insert into deliveries(campaign_id,coupon_id,endpoint_id) select c.id,cp.id,id from webhook_endpoints where campaign_id=c.id and enabled;
 end loop;
 update campaigns set issued_count=issued_count+c.coupons_per_entry where id=c.id;
 insert into audit_events(org_id,action,entity_id,metadata) values(c.org_id,'entry.issued',s.id::text,jsonb_build_object('quantity',c.coupons_per_entry));
 return jsonb_build_object('coupons',result,'replayed',false);
end $$;

create function public.transition_campaign(p_id uuid,p_actor uuid,p_status text) returns void language plpgsql security definer set search_path=public as $$
declare c campaigns; begin
 select * into c from campaigns where id=p_id for update;
 if not exists(select 1 from memberships where org_id=c.org_id and user_id=p_actor and role in('owner','manager')) then raise exception 'Forbidden'; end if;
 if not ((c.status='draft' and p_status in('live','cancelled')) or (c.status='live' and p_status in('paused','closed','cancelled')) or(c.status='paused' and p_status in('live','closed','cancelled'))) then raise exception 'Invalid campaign transition'; end if;
 if p_status='live' and c.ends_at<=now() then raise exception 'End date must be in the future'; end if;
 update campaigns set status=p_status where id=p_id;
 insert into audit_events(org_id,actor_id,action,entity_id,metadata) values(c.org_id,p_actor,'campaign.'||p_status,p_id::text,jsonb_build_object('previous',c.status));
end $$;

create function public.run_draw(p_campaign uuid,p_actor uuid,p_seed text) returns uuid language plpgsql security definer set search_path=public,extensions as $$
declare c campaigns; d uuid; n integer; h text; begin
 select * into c from campaigns where id=p_campaign for update;
 if not exists(select 1 from memberships where org_id=c.org_id and user_id=p_actor and role in('owner','manager')) then raise exception 'Forbidden'; end if;
 select id into d from draws where campaign_id=p_campaign; if found then return d; end if;
 if c.status<>'closed' then raise exception 'Close entries before running the draw'; end if;
 if length(p_seed)<>64 then raise exception 'Invalid seed'; end if;
 select count(distinct s.participant_email) into n from coupons cp join submissions s on s.id=cp.submission_id where cp.campaign_id=c.id and cp.status='active';
 if n<c.winner_count then raise exception 'Not enough distinct eligible participants'; end if;
 select encode(digest(coalesce(string_agg(id::text,',' order by id),''),'sha256'),'hex'),count(*) into h,n from coupons where campaign_id=c.id and status='active';
 insert into draws(campaign_id,seed,pool_hash,pool_count,actor_id) values(c.id,p_seed,h,n,p_actor) returning id into d;
 insert into draw_entries select d,id,encode(digest(p_seed||':'||id::text,'sha256'),'hex') from coupons where campaign_id=c.id and status='active';
 insert into winners(draw_id,campaign_id,coupon_id,rank,prize)
 select d,c.id,coupon_id,row_number() over(order by score,coupon_id),c.prize from (
  select distinct on(s.participant_email) e.coupon_id,e.score from draw_entries e join coupons cp on cp.id=e.coupon_id join submissions s on s.id=cp.submission_id where e.draw_id=d order by s.participant_email,e.score,e.coupon_id
 ) distinct_people order by score,coupon_id limit c.winner_count;
 update campaigns set status='completed' where id=c.id;
 insert into audit_events(org_id,actor_id,action,entity_id,metadata) values(c.org_id,p_actor,'draw.completed',d::text,jsonb_build_object('pool_count',n,'pool_hash',h,'algorithm','sha256-seeded-participant-ranking-v1'));
 return d;
end $$;

create function public.revoke_coupon(p_id uuid,p_actor uuid,p_reason text) returns void language plpgsql security definer set search_path=public as $$
declare c campaigns; cp coupons; begin
 select * into cp from coupons where id=p_id;
 select * into c from campaigns where id=cp.campaign_id for update;
 if not exists(select 1 from memberships where org_id=c.org_id and user_id=p_actor and role in('owner','manager')) then raise exception 'Forbidden'; end if;
 if c.status in('completed','cancelled') or exists(select 1 from draws where campaign_id=c.id) then raise exception 'Draw is frozen; coupons cannot be changed'; end if;
 if length(trim(p_reason))<5 then raise exception 'Reason must have at least 5 characters'; end if;
 update coupons set status='revoked',reason=p_reason where id=p_id;
 insert into audit_events(org_id,actor_id,action,entity_id,metadata) values(c.org_id,p_actor,'coupon.revoked',p_id::text,jsonb_build_object('reason',p_reason));
end $$;

create function public.claim_jobs(p_limit integer) returns setof deliveries language plpgsql security definer set search_path=public as $$ begin
 return query update deliveries set status='processing',attempts=attempts+1,locked_at=now(),lease_token=gen_random_uuid() where id in(select id from deliveries where (status='pending' and next_attempt_at<=now()) or (status='processing' and locked_at<now()-interval '5 minutes') order by created_at for update skip locked limit least(p_limit,10)) returning *;
end $$;

-- Newly-created functions default to PUBLIC EXECUTE: explicitly revoke all privileged RPCs.
do $$ declare f text; begin foreach f in array array['check_rate(text,integer,integer)','issue_entry(uuid,uuid,text,jsonb,integer)','transition_campaign(uuid,uuid,text)','run_draw(uuid,uuid,text)','revoke_coupon(uuid,uuid,text)','claim_jobs(integer)'] loop execute 'revoke all on function public.'||f||' from public, anon, authenticated'; execute 'grant execute on function public.'||f||' to service_role'; end loop; end $$;
grant all on all tables in schema public to service_role;
