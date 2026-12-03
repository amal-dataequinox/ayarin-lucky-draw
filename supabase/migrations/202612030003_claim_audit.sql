create function public.submit_claim(p_token text,p_details jsonb) returns void language plpgsql security definer set search_path=public as $$
declare w winners; o uuid; begin
 select * into w from winners where claim_token=p_token for update;
 if not found or w.status<>'selected' then raise exception 'Claim is unavailable or already submitted'; end if;
 update winners set status='claimed',claim_details=p_details where id=w.id;
 select org_id into o from campaigns where id=w.campaign_id;
 insert into audit_events(org_id,action,entity_id,metadata) values(o,'claim.submitted',w.id::text,jsonb_build_object('source','private_claim_link'));
end $$;
revoke all on function public.submit_claim(text,jsonb) from public,anon,authenticated;
grant execute on function public.submit_claim(text,jsonb) to service_role;
