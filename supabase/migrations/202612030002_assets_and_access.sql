-- Private coupon render cache. Only trusted server code can read/write this bucket.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('coupon-assets','coupon-assets',false,5242880,array['image/png'])
on conflict(id) do nothing;
-- Claim bearer tokens are never exposed through direct authenticated table reads.
revoke select on public.winners from authenticated;
