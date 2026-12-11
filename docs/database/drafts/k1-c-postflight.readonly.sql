-- Run only after an approved carrier migration. No data writes.
begin read only;
select table_name, column_name, udt_name, is_nullable, column_default
from information_schema.columns where table_schema = 'public'
and table_name in ('products','product_variants')
and column_name in ('attributes','attribute_schema_version') order by table_name,column_name;

select c.conrelid::regclass as relation, c.conname, c.convalidated, pg_get_constraintdef(c.oid) as definition
from pg_constraint c where c.conrelid in ('public.products'::regclass,'public.product_variants'::regclass)
order by relation,c.conname;

select 'products' as relation, attribute_schema_version, count(*) from public.products group by attribute_schema_version
union all select 'variants',attribute_schema_version,count(*) from public.product_variants group by attribute_schema_version;
select 'products' as relation, count(*) as invalid_envelopes from public.products
where not ((attributes is null and attribute_schema_version is null)
 or (attributes is not null and attribute_schema_version is not null
 and jsonb_typeof(attributes) = 'object' and attribute_schema_version = 1))
union all select 'variants',count(*) from public.product_variants
where not ((attributes is null and attribute_schema_version is null)
 or (attributes is not null and attribute_schema_version is not null
 and jsonb_typeof(attributes) = 'object' and attribute_schema_version = 1));
select category, count(*) from public.products group by category;
select 'products' as relation, count(*) from public.products
union all select 'variants',count(*) from public.product_variants
union all select 'offers',count(*) from public.offers
union all select 'history',count(*) from public.price_history
union all select 'insights',count(*) from public.product_insights;
-- Compare counts AND exact preflight snapshots of IDs/old fields/Offer/History/
-- Insight values, ACL/RLS, FK/UNIQUE, indexes and triggers. Counts alone cannot
-- prove that prices/provenance/hash or historical content remained unchanged.
-- Re-run preflight ownership checks. Carrier-only deployment must not fill data.
commit;
