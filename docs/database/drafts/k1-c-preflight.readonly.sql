-- READ ONLY; contains no backfill/DDL. Save aggregate output outside Git.
begin read only;
select table_name, column_name, udt_schema, udt_name, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('products','product_variants','offers','price_history','product_insights')
order by table_name, ordinal_position;

select c.conrelid::regclass as relation, c.conname, c.convalidated, pg_get_constraintdef(c.oid) as definition
from pg_constraint c where c.conrelid in (
  'public.products'::regclass, 'public.product_variants'::regclass,
  'public.offers'::regclass, 'public.price_history'::regclass, 'public.product_insights'::regclass)
order by relation, c.conname;

select 'products' as relation, count(*) from public.products
union all select 'variants', count(*) from public.product_variants
union all select 'offers', count(*) from public.offers
union all select 'history', count(*) from public.price_history
union all select 'insights', count(*) from public.product_insights;
select category, count(*) from public.products group by category;
select source, count(*) from public.offers group by source;
select source, count(*) from public.price_history group by source;

select 'history' as relation, count(*) as mismatched_parent_count
from public.price_history h join public.product_variants v on v.id = h.variant_id
where h.product_id <> v.product_id
union all select 'insights', count(*) from public.product_insights i
join public.product_variants v on v.id = i.variant_id where i.product_id <> v.product_id;

select count(*) as incomplete_phone_variants
from public.product_variants v join public.products p on p.id = v.product_id
where p.category = 'phone' and (nullif(btrim(v.storage),'') is null
  or nullif(btrim(v.color),'') is null or nullif(btrim(v.region),'') is null
  or v.condition is null or v.condition not in ('全新','二手','官翻')
  or v.performance is null or v.performance not between 0 and 100);
-- Capacity precision and every required property still need K1-B projection.

select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('products','product_variants','offers','price_history','product_insights');
select table_name, grantee, privilege_type from information_schema.table_privileges
where table_schema = 'public' and table_name in ('products','product_variants','offers','price_history','product_insights')
order by table_name, grantee, privilege_type;
-- Remote migration history, indexes, triggers/RPCs and backup must also be
-- inventoried independently; absent visibility is not evidence of no drift.
commit;
