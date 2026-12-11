-- LOCAL TEST HARNESS, not a production migration.
-- psql via docker exec socket ONLY, fresh dedicated Postgres 17 container.
-- Validates the five relevant core migrations + nullable/provenance + seed,
-- not the full Supabase/Auth/Storage/image-RPC migration stack.
\set ON_ERROR_STOP on
do $guard$
begin
  if current_database() <> 'priceai_k1c_validation' or inet_server_addr() is not null then
    raise exception 'K1C requires disposable local database and Unix socket';
  end if;
  if to_regclass('public.products') is not null then
    raise exception 'K1C requires a fresh empty database';
  end if;
end;
$guard$;
-- These roles belong only to the fresh disposable container's cluster.
do $roles$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end;
$roles$;
\ir ../../../supabase/migrations/20260902000000_create_catalog.sql
\ir ../../../supabase/migrations/20260904000000_create_product_insights_cache.sql
\ir ../../../supabase/migrations/20260905000000_create_price_history.sql
\ir ../../../supabase/migrations/20260906000000_add_catalog_sync_offer_identity.sql
\ir ../../../supabase/migrations/20261206122826_make_offer_facts_nullable_and_add_history_provenance.sql
\ir ../../../supabase/seed.sql

-- Ensure cache preservation is tested on a nonempty synthetic row.
insert into public.product_insights(product_id,variant_id,facts_hash,insight,model)
select product_id,id,repeat('a',64),'{"fixture":true}'::jsonb,'offline-validation'
from public.product_variants order by id limit 1;

create temp table before_rows as
select 'products' as relation,id,to_jsonb(p) as row_value from public.products p
union all select 'variants',id,to_jsonb(v) from public.product_variants v
union all select 'offers',id,to_jsonb(o) from public.offers o
union all select 'history',id::text,to_jsonb(h) from public.price_history h
union all select 'insights',id::text,to_jsonb(i) from public.product_insights i;
create temp table before_acl as
select oid, relacl, relrowsecurity from pg_class where oid in (
 'public.products'::regclass,'public.product_variants'::regclass,'public.offers'::regclass,
 'public.price_history'::regclass,'public.product_insights'::regclass);
create temp table before_constraints as
select conrelid,conname,pg_get_constraintdef(oid) as definition from pg_constraint
where conrelid in ('public.products'::regclass,'public.product_variants'::regclass,
 'public.offers'::regclass,'public.price_history'::regclass,'public.product_insights'::regclass);

\ir k1-c-attribute-carrier.draft.sql
\ir k1-c-attribute-carrier.draft.sql

create temp table after_rows as
select 'products' as relation,id,to_jsonb(p) - 'attributes' - 'attribute_schema_version' as row_value from public.products p
union all select 'variants',id,to_jsonb(v) - 'attributes' - 'attribute_schema_version' from public.product_variants v
union all select 'offers',id,to_jsonb(o) from public.offers o
union all select 'history',id::text,to_jsonb(h) from public.price_history h
union all select 'insights',id::text,to_jsonb(i) from public.product_insights i;
do $snapshots$
begin
  if exists ((select * from before_rows except select * from after_rows)
      union all (select * from after_rows except select * from before_rows)) then
    raise exception 'K1C changed existing rows';
  end if;
  if exists (select 1 from before_acl b join pg_class c on c.oid=b.oid
    where b.relacl is distinct from c.relacl or b.relrowsecurity is distinct from c.relrowsecurity) then
    raise exception 'K1C changed ACL/RLS';
  end if;
  if exists (select 1 from before_constraints b left join pg_constraint c
    on c.conrelid=b.conrelid and c.conname=b.conname
    where c.oid is null or b.definition is distinct from pg_get_constraintdef(c.oid)) then
    raise exception 'K1C changed existing constraints';
  end if;
  if (select count(*) from information_schema.columns where table_schema='public'
    and table_name in ('products','product_variants') and column_name in ('attributes','attribute_schema_version')
    and is_nullable='YES' and column_default is null) <> 4 then
    raise exception 'K1C invalid carrier columns';
  end if;
end;
$snapshots$;

begin;
-- Old applications may still insert without any new columns.
insert into public.products(id,slug,brand,name,category,description,image,specs)
values ('k1c-legacy-insert','k1c-legacy-insert','PriceAI Fixture','离线手机','phone','','','{}');
-- Envelope validation intentionally does not assert complete SKU evidence.
update public.products set attributes='{}',attribute_schema_version=1 where id='k1c-legacy-insert';
-- A legacy update is still accepted. Attributes now may be stale: consumers
-- continue using the legacy DTO, and the pure planner must report a conflict.
update public.products set name='离线手机旧写入' where id='k1c-legacy-insert';
do $negative_tests$
declare
  t record;
  actual text;
begin
  for t in select * from (values
    ($q$update public.products set attributes='{}',attribute_schema_version=null where id='k1c-legacy-insert'$q$,'23514'),
    ($q$update public.products set attributes=null,attribute_schema_version=1 where id='k1c-legacy-insert'$q$,'23514'),
    ($q$update public.products set attributes='{}',attribute_schema_version=2 where id='k1c-legacy-insert'$q$,'23514'),
    ($q$update public.products set attributes='[]',attribute_schema_version=1 where id='k1c-legacy-insert'$q$,'23514'),
    ($q$update public.products set attributes='null',attribute_schema_version=1 where id='k1c-legacy-insert'$q$,'23514'),
    ($q$update public.product_variants set attributes='{}',attribute_schema_version=null$q$,'23514'),
    ($q$update public.product_variants set attributes=null,attribute_schema_version=1$q$,'23514'),
    ($q$update public.product_variants set attributes='[]',attribute_schema_version=1$q$,'23514'),
    ($q$update public.product_variants set storage=null$q$,'23502'),
    ($q$update public.products set category='clothing' where id='k1c-legacy-insert'$q$,'23514'),
    ($q$update public.offers set variant_id='k1c-missing-variant'$q$,'23503')
  ) as checks(statement,expected) loop
    begin
      execute t.statement;
      raise exception 'K1C expected a constraint failure';
    exception when others then
      get stacked diagnostics actual = returned_sqlstate;
      if actual <> t.expected then raise; end if;
    end;
  end loop;
end;
$negative_tests$;
-- Persist/read a clothing envelope in a TEMP fixture table only; public
-- products.category remains phone, and no runtime registry is changed.
create temp table offline_clothing_contract(product_id text,variant_id text,attributes jsonb);
insert into offline_clothing_contract values ('offline-shirt','offline-shirt-cn-m-blue',
 '{"clothing.style":{"state":"known","kind":"string","value":"OWN-SHIRT-1"},"clothing.color":{"state":"known","kind":"string","value":"蓝色"},"clothing.size_system":{"state":"known","kind":"enum","value":"CN"},"clothing.size":{"state":"known","kind":"enum","value":"M"}}');
do $clothing$
begin
 if (select attributes #>> '{clothing.size,value}' from offline_clothing_contract) is distinct from 'M'
 then raise exception 'K1C clothing roundtrip failed'; end if;
end;
$clothing$;
rollback;
\ir k1-c-preflight.readonly.sql
\ir k1-c-postflight.readonly.sql
-- Verify that the preflight ownership query detects an injected wrong parent.
begin;
update public.price_history set product_id=(select id from public.products where id<>price_history.product_id order by id limit 1)
where id=(select id from public.price_history order by id limit 1);
do $anomaly$
begin
 if (select count(*) from public.price_history h join public.product_variants v on v.id=h.variant_id where h.product_id<>v.product_id) <> 1
 then raise exception 'K1C preflight missed parent anomaly'; end if;
end;
$anomaly$;
-- Postflight must detect an invalid envelope if a constraint is absent/drifted.
alter table public.products drop constraint products_attributes_envelope_v1_check;
update public.products set attributes='[]',attribute_schema_version=1 where id=(select id from public.products order by id limit 1);
do $envelope_anomaly$
begin
 if (select count(*) from public.products where not ((attributes is null and attribute_schema_version is null)
 or (attributes is not null and attribute_schema_version is not null and jsonb_typeof(attributes)='object' and attribute_schema_version=1))) <> 1
 then raise exception 'K1C postflight missed envelope anomaly'; end if;
end;
$envelope_anomaly$;
rollback;
select 'local_core_carrier_validation_passed' as result;
-- Remove the dedicated container explicitly after inspection. Never run this
-- against the existing local Supabase development database or a linked target.
