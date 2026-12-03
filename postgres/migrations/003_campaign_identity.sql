-- Preserve existing campaigns' email-based eligibility; new campaigns choose their field.
alter table public.campaigns add column identifier_field text not null default 'email';
alter table public.submissions add column participant_identity text;
alter table public.submissions add column identifier_field text not null default 'email';
update public.submissions set participant_identity=lower(trim(participant_email));
alter table public.submissions alter column participant_identity set not null;
create index submissions_campaign_identifier on public.submissions(campaign_id,participant_identity);
create or replace function public.issue_entry(p_campaign uuid,p_key uuid,p_hash text,p_answers jsonb,p_version integer) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare c campaigns; s submissions; cp coupons; result jsonb='[]'; i integer; em text; ident text; f jsonb; begin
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
 em=lower(trim(coalesce(p_answers->>'email','')));
 select value into f from jsonb_array_elements(c.fields) where value->>'id'=c.identifier_field;
 if f is null or f->>'type' not in ('text','email','tel') or coalesce((f->>'required')::boolean,false)=false or (f->'condition' is not null and f->'condition'<>'null'::jsonb) then raise exception 'Invalid campaign identifier configuration'; end if;
 ident=lower(trim(coalesce(p_answers->>c.identifier_field,'')));
 if length(ident)=0 or length(ident)>254 then raise exception 'A valid unique identifier is required'; end if;
 if f->>'type'='tel' then
  ident=regexp_replace(ident,'[[:space:]().-]','','g');
  if ident !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Phone identifier must include its country code'; end if;
 end if;
 if length(trim(coalesce(p_answers->>'name','')))=0 then raise exception 'Name required'; end if;
 if (select count(*) from submissions where campaign_id=p_campaign and participant_identity=ident)>=c.per_person_limit then raise exception 'Entry limit reached for this identifier'; end if;
 insert into submissions(campaign_id,idempotency_key,request_hash,participant_email,participant_name,participant_identity,identifier_field,answers,form_version,form_snapshot,terms_snapshot) values(p_campaign,p_key,p_hash,em,p_answers->>'name',ident,c.identifier_field,p_answers,c.form_version,c.fields,c.terms) returning * into s;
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

create or replace function public.run_draw(p_campaign uuid,p_actor uuid,p_seed text) returns uuid language plpgsql security definer set search_path=public,extensions as $$
declare c campaigns; d uuid; n integer; h text; begin
 select * into c from campaigns where id=p_campaign for update;
 if not exists(select 1 from memberships where org_id=c.org_id and user_id=p_actor and role in('owner','manager')) then raise exception 'Forbidden'; end if;
 select id into d from draws where campaign_id=p_campaign; if found then return d; end if;
 if c.status<>'closed' then raise exception 'Close entries before running the draw'; end if;
 if length(p_seed)<>64 then raise exception 'Invalid seed'; end if;
 select count(distinct s.participant_identity) into n from coupons cp join submissions s on s.id=cp.submission_id where cp.campaign_id=c.id and cp.status='active';
 if n<c.winner_count then raise exception 'Not enough distinct eligible participants'; end if;
 select encode(digest(coalesce(string_agg(id::text,',' order by id),''),'sha256'),'hex'),count(*) into h,n from coupons where campaign_id=c.id and status='active';
 insert into draws(campaign_id,seed,pool_hash,pool_count,actor_id,algorithm) values(c.id,p_seed,h,n,p_actor,'sha256-seeded-campaign-identity-v2') returning id into d;
 insert into draw_entries select d,id,encode(digest(p_seed||':'||id::text,'sha256'),'hex') from coupons where campaign_id=c.id and status='active';
 insert into winners(draw_id,campaign_id,coupon_id,rank,prize)
 select d,c.id,coupon_id,row_number() over(order by score,coupon_id),c.prize from (
  select distinct on(s.participant_identity) e.coupon_id,e.score from draw_entries e join coupons cp on cp.id=e.coupon_id join submissions s on s.id=cp.submission_id where e.draw_id=d order by s.participant_identity,e.score,e.coupon_id
 ) distinct_people order by score,coupon_id limit c.winner_count;
 update campaigns set status='completed' where id=c.id;
 insert into audit_events(org_id,actor_id,action,entity_id,metadata) values(c.org_id,p_actor,'draw.completed',d::text,jsonb_build_object('pool_count',n,'pool_hash',h,'algorithm','sha256-seeded-campaign-identity-v2'));
 return d;
end $$;

