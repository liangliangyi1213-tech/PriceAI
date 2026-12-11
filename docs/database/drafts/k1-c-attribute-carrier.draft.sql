-- REVIEW DRAFT ONLY. Outside supabase/migrations deliberately: no CLI deployment.
-- Carrier foundation only; no backfill, no category unlock, no grants/functions.
-- Obtain a fresh schema/history inventory, verified backup and explicit approval
-- before promoting a reviewed copy to a NEW forward migration.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
lock table public.products, public.product_variants in access exclusive mode;

-- IF NOT EXISTS alone would hide incompatible prior objects. Refuse that drift.
do $preconditions$
declare
  t text;
  col record;
begin
  foreach t in array array['products', 'product_variants'] loop
    for col in
      select column_name, udt_schema, udt_name, is_nullable, column_default, is_generated
      from information_schema.columns
      where table_schema = 'public' and table_name = t
        and column_name in ('attributes', 'attribute_schema_version')
    loop
      if col.udt_schema <> 'pg_catalog'
        or col.udt_name <> (case when col.column_name = 'attributes' then 'jsonb' else 'int4' end)
        or col.is_nullable <> 'YES' or col.column_default is not null
        or col.is_generated <> 'NEVER'
      then
        raise exception 'K1C incompatible existing attribute carrier';
      end if;
    end loop;
  end loop;
end;
$preconditions$;

alter table public.products
  add column if not exists attributes jsonb null,
  add column if not exists attribute_schema_version integer null;
alter table public.product_variants
  add column if not exists attributes jsonb null,
  add column if not exists attribute_schema_version integer null;

-- Explicit NULL tests avoid a CHECK passing through SQL UNKNOWN.
-- Version 1 is the only deployed TS contract. A new version requires review.
-- This checks the envelope, NOT attribute completeness or provider evidence.
do $constraints$
declare
  t text;
  constraint_name text;
  existing record;
  expected_expression text;
  predicate text := '(attributes IS NULL AND attribute_schema_version IS NULL)
    OR (attributes IS NOT NULL AND attribute_schema_version IS NOT NULL
      AND jsonb_typeof(attributes) = ''object''::text AND attribute_schema_version = 1)';
begin
  -- Compare native parse trees rendered by the same server/types, rather than
  -- erasing parentheses (which could hide different AND/OR precedence).
  -- Probe is session-local, contains no rows and is dropped on commit/rollback.
  execute format('create temp table priceai_k1c_envelope_probe
    (attributes jsonb, attribute_schema_version integer,
     constraint priceai_k1c_envelope_probe_check check (%s)) on commit drop', predicate);
  select pg_get_expr(c.conbin,c.conrelid) into expected_expression
  from pg_constraint c where c.conrelid = 'pg_temp.priceai_k1c_envelope_probe'::regclass
    and c.conname = 'priceai_k1c_envelope_probe_check';
  foreach t in array array['products', 'product_variants'] loop
    constraint_name := t || '_attributes_envelope_v1_check';
    select c.contype, c.convalidated, c.connoinherit, pg_get_expr(c.conbin, c.conrelid) as expression
      into existing from pg_constraint c
      where c.conrelid = format('public.%I', t)::regclass and c.conname = constraint_name;
    if found then
      -- Conservative repeatability: an unexpected constraint is never dropped.
      if existing.contype <> 'c' or existing.convalidated is not true or existing.connoinherit
        or existing.expression is distinct from expected_expression
      then
        raise exception 'K1C incompatible existing attribute constraint';
      end if;
    else
      execute format('alter table public.%I add constraint %I check (%s)', t, constraint_name, predicate);
    end if;
  end loop;
end;
$constraints$;
commit;
