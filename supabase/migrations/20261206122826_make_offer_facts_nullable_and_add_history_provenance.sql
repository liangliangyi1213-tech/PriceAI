begin;

-- Keep only explicitly known provenance values. Unknown historical strings are
-- safely demoted to unknown rather than guessed as platform-verified facts.
update public.offers
set source = case lower(btrim(source))
  when 'mock' then 'mock'
  when 'seed' then 'seed'
  when 'catalog' then 'catalog'
  when 'platform_sync' then 'platform_sync'
  when 'verified_platform' then 'verified_platform'
  when 'live_platform' then 'live_platform'
  when 'unknown' then 'unknown'
  else 'unknown'
end;

-- Temporary SQL seed rows were inserted before offers.source was explicit.
-- Backfill only their exact, deterministic fingerprint; never promote generic
-- catalog rows to seed based on platform name alone.
update public.offers
set source = 'seed'
where source = 'catalog'
  and url = '#'
  and (
    (platform = '京东' and seller = '品牌旗舰店' and title = '官方正品'
      and id = variant_id || '-jd' and offer_identity = 'legacy:' || variant_id || '-jd')
    or (platform = '淘宝' and seller = '官方旗舰店' and title = '官方正品'
      and id = variant_id || '-tb' and offer_identity = 'legacy:' || variant_id || '-tb')
    or (platform = '拼多多' and seller = '百亿补贴' and title = '正品补贴'
      and id = variant_id || '-pdd' and offer_identity = 'legacy:' || variant_id || '-pdd')
  );

alter table public.offers
  alter column rating drop not null,
  alter column sales drop not null,
  alter column shipping drop not null,
  alter column warranty drop not null,
  alter column source set default 'unknown';

alter table public.offers
  add constraint offers_source_canonical_check
  check (source in ('mock', 'seed', 'catalog', 'platform_sync', 'verified_platform', 'live_platform', 'unknown'));

alter table public.price_history add column source text;

-- The existing SQL seed history has exactly these 15 fixture identities. All
-- other pre-migration history stays unknown: platform labels never prove
-- provenance, and no wildcard or product-name-only matching is used here.
update public.price_history
set source = case
  when (product_id, variant_id, platform, external_offer_id) in (
    values
      ('apple-iphone-16-pro', 'apple-iphone-16-pro-256GB-黑色', 'mock-jd', 'mock-iphone-16-pro-01'),
      ('apple-iphone-16-pro', 'apple-iphone-16-pro-256GB-黑色', 'mock-jd', 'mock-iphone-16-pro-02'),
      ('apple-iphone-16-pro', 'apple-iphone-16-pro-256GB-黑色', 'mock-taobao', 'mock-iphone-16-pro-03'),
      ('apple-iphone-16-pro', 'apple-iphone-16-pro-256GB-黑色', 'mock-pdd', 'mock-iphone-16-pro-04'),
      ('apple-iphone-16-pro', 'apple-iphone-16-pro-256GB-黑色', 'mock-pdd', 'mock-iphone-16-pro-05'),
      ('apple-iphone-16', 'apple-iphone-16-256GB-黑色', 'mock-jd', 'mock-iphone-16-01'),
      ('apple-iphone-16', 'apple-iphone-16-256GB-黑色', 'mock-jd', 'mock-iphone-16-02'),
      ('apple-iphone-16', 'apple-iphone-16-256GB-黑色', 'mock-taobao', 'mock-iphone-16-03'),
      ('apple-iphone-16', 'apple-iphone-16-256GB-黑色', 'mock-pdd', 'mock-iphone-16-04'),
      ('apple-iphone-16', 'apple-iphone-16-256GB-黑色', 'mock-pdd', 'mock-iphone-16-05'),
      ('xiaomi-15', 'xiaomi-15-256GB-黑色', 'mock-jd', 'mock-xiaomi-15-01'),
      ('xiaomi-15', 'xiaomi-15-256GB-黑色', 'mock-jd', 'mock-xiaomi-15-02'),
      ('xiaomi-15', 'xiaomi-15-256GB-黑色', 'mock-taobao', 'mock-xiaomi-15-03'),
      ('xiaomi-15', 'xiaomi-15-256GB-黑色', 'mock-pdd', 'mock-xiaomi-15-04'),
      ('xiaomi-15', 'xiaomi-15-256GB-黑色', 'mock-pdd', 'mock-xiaomi-15-05')
  )
  then 'seed'
  else 'unknown'
end;

alter table public.price_history
  alter column source set default 'unknown',
  alter column source set not null,
  add constraint price_history_source_canonical_check
  check (source in ('mock', 'seed', 'catalog', 'platform_sync', 'verified_platform', 'live_platform', 'unknown'));

commit;
