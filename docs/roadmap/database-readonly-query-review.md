# K5-C2-Q：R0–R4逐条只读查询审查包

状态：**DRAFT / NOT EXECUTED / BLOCKED**。基线 `70d7248f882540b42b3819f1ff102b8ba6c31ce2`。本文件只供审查，不是执行授权或自动脚本；本轮未连接数据库、未执行任何SQL。四项生产P0继续UNKNOWN，生产MVP仍NOT READY。

范围依据：[治理设计](database-p0-governance-design.md)、[本地对象与13份迁移盘点](database-governance-audit.md)、[能力总表](capability-matrix.md)、[审批边界](dependency-and-blockers.md)。13个版本来自 `supabase/migrations/`；Product/Variant/Offer字段依据M01/M04/M13，cache依据M02，History依据M03/M13，父复合键依据M06；[Seed规则](../../supabase/seed.sql)只用于冻结候选，不证明真实权限或生产存在性。

## 1. 通用审查与执行前条件

- 每个编号单独批准；批准R0不批准R1–R4；同包元数据不等于业务聚合批准。控制台证据单独批准；非生产重放、生产DDL/DML、ACL修改、Storage、备份读取/恢复均不在本包授权内。
- 必填：准确Supabase项目引用与归属、生产/非生产声明、目标部署SHA、查询编号及最终文本版本、操作者/只读角色、执行窗口、预算、结果位置/访问者/保留期限、裁决人。当前均未绑定具体目标或获批执行。`config.toml`中的本地project_id不是远程身份凭证；不从`.env.local`提取目标或密钥。
- 由获批执行设施保证只读会话、每次一个查询、明确结束事务；本文件不提供连接、授权、切角色或执行包装器。不得自动使用service_role、owner、BYPASSRLS、SET ROLE或提权。SQL Editor若只能以高权限身份执行，不视为最小只读通道：停止，改由获批管理员提供受限证据或另审通道。
- **M预算（元数据）**：建议statement timeout 5秒、lock timeout 1秒、每项最多500行；不扫业务表。**A预算（全表聚合）**：建议statement timeout 10秒、lock timeout 1秒，一次一条，结果最多20行。**P预算（24点查）**：建议statement timeout 5秒、lock timeout 1秒，结果1行。均是待批准建议，不是已配置值；超时停止并记UNKNOWN，不自动提高预算或重试。行数限制不能限制扫描成本。
- 全表聚合先由元数据估算规模；规模未知、超预算或高峰期则BLOCKED。SELECT仍可能取得AccessShare锁、消耗IO并与DDL竞争；不加FOR UPDATE、不调用EXPLAIN ANALYZE，不长事务。各条不同快照可能变化，不将其拼成原子快照证明。
- 下列查询文本只直接调用已知内置函数，不直接调用业务RPC或自定义函数。执行设施还须确认安全名称解析（pg_catalog优先）、不存在将读取重写到未知函数的规则；本文件不提供修改会话的命令。**业务表SELECT仍会求值适用的RLS Policy，Policy可能间接调用自定义函数，不能仅凭SELECT或只读事务认定无副作用。** 所有涉及表的适用Policy、函数/操作符依赖必须先由获批管理员提供脱敏定义完成独立审查；未知、可能外联或有副作用则业务聚合保持BLOCKED，不试执行。此处没有新增任意函数正文读取授权。R0若发现对象不是普通表、存在分区/继承、额外列权限、类型漂移，后续数据查询**NEEDS REVIEW**。读取函数定义也不等于允许执行函数；不调用图片promote/claim等写入RPC。Policy查询只判断条件存在性，不解码或输出未知表达式。
- RLS可隐藏行，低权限目录也可能不可见。查询成功/计数0不能证明全库无异常；必须记录获批角色是否具有所需完整可见性，不能为追求完整性自动绕过RLS。缺权限、结果截断、视图过滤、隐藏对象均UNKNOWN，不当作不存在或PASS。
- 输出仅项目别名、必要对象/字段元数据、内置角色分类、稳定状态及聚合数。不得输出连接串、账号、Token、AI JSON、facts_hash、商品ID行、未知Source词值/散列、未知policy原文或备份内容。聚合仅限受限审批产物，不用于公开报表；低计数能否保留须审批人决定，若压制则不可据此断言精确零异常。记录查询编号、版本、时间、耗时、截断/超时及可见性声明。输出目录与保留期未批准前不得执行。

## 2. R0：先确认环境，再检查基础元数据

### R0-01 人工项目身份（控制台，不执行SQL）

由项目所有者提供已去标识化的：准确项目引用与批准目标的核对结果、组织归属确认、环境标签、目标部署SHA与数据源映射确认。不导出连接信息、账户/账单、密钥。SQL中的数据库名通常不能唯一证明Supabase项目，也不以网页标题或环境变量名称替代。对象：项目设置与部署数据源映射，不含业务数据；权限：获批控制台只读或所有者脱敏证明；成本：人工单次，不触发修改。PASS=目标与批准一致且身份链可核实；FAIL=目标不符；缺材料=UNKNOWN/BLOCKED。此项通过前不建立数据库连接。

### R0-02 数据库版本与会话只读状态

```sql
SELECT pg_catalog.current_setting('server_version_num') AS server_version_num,
       pg_catalog.current_setting('transaction_read_only') AS transaction_read_only;
```

对象：仅系统设置；最小权限：已获批只读连接可见设置；无业务数据/数据库名/角色名。预算M，常量成本。PASS=版本符合最终审查前提且只读为on；off=FAIL并停止；不可读/版本未评估=UNKNOWN。只读标志不证明最小权限或网络隔离，也不批准任何函数调用。

### R0-03 九表存在性、对象种类、RLS及规模估计

```sql
WITH expected(table_name) AS (VALUES
 ('products'), ('product_variants'), ('offers'), ('price_history'),
 ('product_insights'), ('catalog_sync_runs'), ('product_images'),
 ('product_image_primary_events'), ('product_image_mirror_jobs'))
SELECT e.table_name, c.oid IS NOT NULL AS catalog_visible,
       c.relkind, c.relispartition, c.relrowsecurity, c.relforcerowsecurity,
       EXISTS (SELECT 1 FROM pg_catalog.pg_inherits i WHERE i.inhrelid = c.oid OR i.inhparent = c.oid) AS has_inheritance,
       EXISTS (SELECT 1 FROM pg_catalog.pg_rewrite w WHERE w.ev_class = c.oid) AS has_rewrite_rules,
       c.reltuples AS estimated_rows, c.relpages AS estimated_pages
FROM expected e
LEFT JOIN pg_catalog.pg_namespace n ON n.nspname = 'public'
LEFT JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid
                              AND c.relname = e.table_name
ORDER BY e.table_name;
```

对象：pg_namespace/pg_class限定public九表；系统目录可见权限，预算M，9行，无业务值。reltuples可能过时或为-1，不能当精确计数/扫描许可。PASS=预期普通表存在且定义符合本地；可见缺失/错误种类=FAIL；目录可见性不足=UNKNOWN。分区/继承另审，不自动查询后代。

### R0-04 字段形状（不输出默认值、注释或业务数据）

```sql
SELECT c.relname AS table_name, a.attnum AS position, a.attname AS column_name,
       pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type,
       a.attnotnull, a.atthasdef, a.attgenerated
FROM pg_catalog.pg_attribute a
JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname IN
 ('products','product_variants','offers','price_history','product_insights',
  'catalog_sync_runs','product_images','product_image_primary_events','product_image_mirror_jobs')
 AND a.attnum > 0 AND NOT a.attisdropped
ORDER BY c.relname, a.attnum;
```

对象/权限：相关系统目录，M预算；仅字段名/类型/非空与默认存在标志。与本地13份定义逐列对照；明确差异FAIL，受限可见性UNKNOWN。自定义类型或超500行NEEDS REVIEW；不求值DEFAULT/生成表达式，不查询新发现字段。

### R0-05 Migration History结构发现

```sql
SELECT c.relname AS table_name, c.relkind, a.attname AS column_name,
       pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type
FROM pg_catalog.pg_namespace n
JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid
LEFT JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid
                                  AND a.attnum > 0 AND NOT a.attisdropped
WHERE n.nspname = 'supabase_migrations' AND c.relname = 'schema_migrations'
ORDER BY a.attnum;
```

此处名称只是待确认的平台管理对象，不由本地13份迁移创建。仅目录M权限/预算，无业务数据。PASS=可核实普通表及version列的实际形状，允许送审下一条；未发现/不可见UNKNOWN，不创建对象，不读取statements/name等字段。其他管理位置NEEDS REVIEW。

### R0-06 已登记版本（条件草案：NEEDS REVIEW）

仅R0-05确认普通表、version为text及获准列级SELECT后，以下文本才可提交执行审批；无该结构则不用它、不猜字段。

```sql
SELECT version
FROM supabase_migrations.schema_migrations
WHERE version ~ '^[0-9]{14}$'
ORDER BY version
LIMIT 100;
```

权限：该schema USAGE及仅version列SELECT，不能为此授全schema读取。M预算；版本登记可能全表扫描/排序，100行上限若触顶即UNKNOWN，需要另审规模，不自动翻页。预期13版本：20260902000000、20260904000000、20260905000000、20260906000000、20260907000000、20260912000000、20260912010000、20260912020000、20260914000000、20260915000000、20260915010000、20260920135304、20261206122826。过滤外格式不能默认为无记录：格式完整性需管理员另提供“总数/14位格式数”的脱敏证明，未提供则整体UNKNOWN。批准版本集合一致才对应PASS；缺失/额外版本为drift待审，不自动repair或重放。登记一致不证明历史SQL正文完全一致或曾成功恢复。

### R0-07 约束形状（不输出CHECK表达式）

```sql
SELECT c.relname AS table_name, k.conname, k.contype, k.convalidated,
       k.condeferrable, k.condeferred, k.conkey,
       pn.nspname AS referenced_schema, pc.relname AS referenced_table,
       k.confkey, k.confdeltype, k.confupdtype
FROM pg_catalog.pg_constraint k
JOIN pg_catalog.pg_class c ON c.oid = k.conrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN pg_catalog.pg_class pc ON pc.oid = k.confrelid
LEFT JOIN pg_catalog.pg_namespace pn ON pn.oid = pc.relnamespace
WHERE n.nspname = 'public' AND c.relname IN
 ('products','product_variants','offers','price_history','product_insights',
  'catalog_sync_runs','product_images','product_image_primary_events','product_image_mirror_jobs')
ORDER BY c.relname, k.conname;
```

系统目录M权限/预算；返回名称、类型、列序号及FK动作，与R0-04列序号映射。无业务数据。已验证且键/目标/动作匹配才对应PASS；缺约束/未验证/错目标FAIL，隐藏UNKNOWN。仅同名不等于同定义；CHECK全文/触发器/函数语义不由本条验证，需另审安全元数据材料，不宣称完整schema无drift。

### R0-08 备份配置（控制台，独立审批）

由获批控制台只读操作者提供目标别名、备份/PITR是否启用、保留窗口、最近成功状态/时间、可用恢复点覆盖，以及既有恢复演练报告的存在性和日期；不下载备份、不读取备份行、不启动恢复、不访问Storage。权限或控制台能力不足由所有者提供脱敏证明，不扩大SQL权限。单次人工查证，无业务内容。配置符合拟定RPO/RTO才“配置核验PASS”；恢复能力仍需独立演练，不因启用PITR就PASS。缺记录UNKNOWN、已知不满足FAIL。

## 3. R1：AI缓存权限与计数

### R1-M1 内置角色属性与可继承权限链摘要

```sql
SELECT r.rolname AS builtin_role, r.rolsuper, r.rolinherit, r.rolbypassrls,
       pg_catalog.pg_has_role(r.oid, c.relowner, 'USAGE') AS owner_privileges_available
FROM pg_catalog.pg_roles r
JOIN pg_catalog.pg_namespace n ON n.nspname = 'public'
JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid AND c.relname = 'product_insights'
WHERE r.rolname IN ('anon','authenticated','service_role')
ORDER BY r.rolname;
```

权限：相关角色/表目录可见；M预算，最多3行；不读pg_authid/密码/用户清单、不输出自定义角色名。结合R0-03 owner/RLS条件；拥有者权限/BYPASSRLS是绕过候选，不单独宣判公开可写。缺角色/继承可见性UNKNOWN；与批准最小身份不符FAIL。USAGE是当前可用继承摘要，不穷尽可SET ROLE路径；连接角色、角色切换权限及API映射仍需管理员限定证明，未取得不关闭风险。

### R1-M2 表与列有效权限（包含PUBLIC/继承带来的权限）

```sql
SELECT r.rolname AS builtin_role,
       pg_catalog.has_schema_privilege(r.oid, n.oid, 'USAGE') AS schema_usage,
       pg_catalog.has_table_privilege(r.oid, c.oid, 'SELECT') AS table_select,
       pg_catalog.has_table_privilege(r.oid, c.oid, 'INSERT') AS table_insert,
       pg_catalog.has_table_privilege(r.oid, c.oid, 'UPDATE') AS table_update,
       pg_catalog.has_table_privilege(r.oid, c.oid, 'DELETE') AS table_delete,
       pg_catalog.has_any_column_privilege(r.oid, c.oid, 'SELECT') AS any_column_select,
       pg_catalog.has_any_column_privilege(r.oid, c.oid, 'INSERT') AS any_column_insert,
       pg_catalog.has_any_column_privilege(r.oid, c.oid, 'UPDATE') AS any_column_update
FROM pg_catalog.pg_roles r
JOIN pg_catalog.pg_namespace n ON n.nspname = 'public'
JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid AND c.relname = 'product_insights'
WHERE r.rolname IN ('anon','authenticated','service_role')
ORDER BY r.rolname;
```

系统目录及内置权限检查，M预算，无业务数据。不试写、不执行Policy。列级部分授权不等于完整INSERT可行，出现any-column权限须进一步限定列审查；Policy、API暴露、角色切换/可信writer部署也未由本条证明。适用公开写权限+宽policy等证据齐全则FAIL；可信写与旧客户端兼容证据齐全才整体PASS；否则UNKNOWN。

### R1-M3 Policy结构与条件存在性

```sql
SELECT row_number() OVER (ORDER BY p.oid) AS policy_no,
       p.polcmd, p.polpermissive,
       0::oid = ANY(p.polroles) AS applies_public,
       ARRAY(SELECT r.rolname FROM pg_catalog.pg_roles r
             WHERE r.rolname IN ('anon','authenticated','service_role')
               AND r.oid = ANY(p.polroles) ORDER BY r.rolname) AS direct_builtin_roles,
       EXISTS (SELECT 1 FROM pg_catalog.unnest(p.polroles) x(role_oid)
               WHERE x.role_oid <> 0 AND NOT EXISTS
                (SELECT 1 FROM pg_catalog.pg_roles r WHERE r.oid = x.role_oid
                 AND r.rolname IN ('anon','authenticated','service_role'))) AS other_role_scope,
       CASE WHEN p.polqual IS NULL THEN 'absent'
            ELSE 'present_needs_expression_review' END AS using_class,
       CASE WHEN p.polwithcheck IS NULL THEN 'absent'
            ELSE 'present_needs_expression_review' END AS check_class
FROM pg_catalog.pg_policy p
JOIN pg_catalog.pg_class c ON c.oid = p.polrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname = 'product_insights'
ORDER BY p.oid;
```

目录M权限/预算，无表达式解码/执行或原文输出。本条不证明条件为true，也不证明任何依赖函数无副作用；表达式及依赖需获批管理员脱敏材料另审。自定义角色适用范围、继承适用、restrictive与permissive组合均NEEDS REVIEW；WITH CHECK缺省还可能继承USING，不视为拒绝。0行只有可见性完整才证明无policy；任意未知不能推为安全。按R1-M2与实际RLS共同判定，不用policy数量判PASS。

### R1-M4 未来对象默认ACL摘要

```sql
SELECT CASE WHEN d.defaclnamespace = 0 THEN 'global' ELSE 'public' END AS scope,
       d.defaclobjtype,
       CASE WHEN a.grantee = 0 THEN 'PUBLIC'
            WHEN r.rolname IN ('anon','authenticated','service_role') THEN r.rolname
            ELSE 'other_role' END AS grantee_class,
       a.privilege_type, a.is_grantable
FROM pg_catalog.pg_default_acl d
LEFT JOIN pg_catalog.pg_namespace n ON n.oid = d.defaclnamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) a
LEFT JOIN pg_catalog.pg_roles r ON r.oid = a.grantee
WHERE d.defaclobjtype = 'r' AND (d.defaclnamespace = 0 OR n.nspname = 'public')
ORDER BY scope, grantee_class, a.privilege_type;
```

目录M预算；不输出创建者/授权者姓名，无业务数据。未输出creator归属导致只能作默认权限线索，不能定位所有writer或当前表ACL；管理员按获批创建者提供关联摘要另审。0行不等于没有系统默认权限，结果不关闭P0。

### R1-A1 缓存总数（业务聚合，单独批准）

```sql
SELECT count(*) AS visible_cache_rows FROM public.product_insights;
```

仅计数SELECT权限及schema USAGE；A预算，全表/索引扫描可能昂贵。无JSON/hash/model/时间输出，不以记录格式追认可信。完整可见性已证明才可用作总量；否则仅可见行数/UNKNOWN。总数无论多少均不能证明缓存可信。当前无已实现的可信writer标记，可信/不可信条数查询 **NEEDS REVIEW**，不得虚构trust列；由管理员提供受限来源审计存在性与覆盖摘要，不查原始建议。

## 4. R2：复合归属与错绑计数

### R2-M1 约束与索引

约束复用R0-07（审批需明确包含products/product_variants/price_history/product_insights）。另审以下索引元数据：

```sql
SELECT c.relname AS table_name, i.indisunique, i.indisprimary,
       i.indisvalid, i.indisready, i.indnkeyatts, i.indnatts,
       i.indkey::text AS attribute_numbers,
       i.indexprs IS NOT NULL AS has_expression,
       i.indpred IS NOT NULL AS is_partial
FROM pg_catalog.pg_index i
JOIN pg_catalog.pg_class c ON c.oid = i.indrelid
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relname IN
 ('product_variants','price_history','product_insights')
ORDER BY c.relname, i.indexrelid;
```

目录M预算，无业务数据/索引表达式。列序号与R0-04核对；检查父(product_id,id)有效非partial唯一键、子FK列顺序和验证状态。表达式/partial索引不冒充普通复合键；复杂操作符类/排序/分区等NEEDS REVIEW。不仅凭名字或有某索引判PASS。

### R2-A1 / R2-A2 两子表归属聚合

R2-A1：

```sql
SELECT count(*) AS visible_rows,
       count(*) FILTER (WHERE v.id IS NULL) AS variant_missing_or_hidden,
       count(*) FILTER (WHERE p.id IS NULL) AS product_missing_or_hidden,
       count(*) FILTER (WHERE v.id IS NOT NULL AND v.product_id IS DISTINCT FROM h.product_id) AS ownership_mismatch
FROM public.price_history h
LEFT JOIN public.product_variants v ON v.id = h.variant_id
LEFT JOIN public.products p ON p.id = h.product_id;
```

R2-A2：

```sql
SELECT count(*) AS visible_rows,
       count(*) FILTER (WHERE v.id IS NULL) AS variant_missing_or_hidden,
       count(*) FILTER (WHERE p.id IS NULL) AS product_missing_or_hidden,
       count(*) FILTER (WHERE v.id IS NOT NULL AND v.product_id IS DISTINCT FROM h.product_id) AS ownership_mismatch
FROM public.product_insights h
LEFT JOIN public.product_variants v ON v.id = h.variant_id
LEFT JOIN public.products p ON p.id = h.product_id;
```

权限：获准子表(product_id,variant_id)、Variant(id,product_id)、Product(id)列SELECT及schema USAGE；只读角色不需insight/价格等列。各A预算、各1行，可能完整子表扫描和父键join，分开批准。无业务ID输出。父/子RLS完整可见性未证实时missing不能当实际孤儿，0也不能关闭风险。完整可见时异常>0为FAIL；零只说明该快照无错绑，复合约束未建立/验证仍是控制缺口。

## 5. R3：Source分类及证据覆盖

### R3-A1 分类聚合（只输出固定类别）

```sql
WITH classified AS (
 SELECT 'offers'::text AS object_name,
        CASE WHEN source IS NULL THEN 'null'
             WHEN pg_catalog.btrim(source) = '' THEN 'blank'
             WHEN source IN ('mock','seed','catalog','platform_sync','verified_platform','live_platform','unknown') THEN source
             ELSE 'other' END AS source_class
 FROM public.offers
 UNION ALL
 SELECT 'price_history',
        CASE WHEN source IS NULL THEN 'null'
             WHEN pg_catalog.btrim(source) = '' THEN 'blank'
             WHEN source IN ('mock','seed','catalog','platform_sync','verified_platform','live_platform','unknown') THEN source
             ELSE 'other' END
 FROM public.price_history)
SELECT object_name, source_class, count(*) AS visible_rows
FROM classified GROUP BY object_name, source_class ORDER BY object_name, source_class;
```

权限：仅两表source列SELECT及schema USAGE；A预算，最多20行，两个表扫描必须同时获批；若只批准其中一表，需先审减去相应UNION的最终文本。R0确认M13字段存在才可送执行。未知字符串始终归other，不输出原文/长度/散列，不lower后伪装canonical。结果中的合法分类不证明用途授权。完整可见且不符合canonical约束的数据为FAIL；符合仅代表当前分类兼容，历史原值保护仍UNKNOWN。

### R3-E1 原始证据覆盖（人工材料：NEEDS REVIEW）

当前13份迁移没有原始来源审计表/覆盖字段，不生成不存在表的SQL。需要所有者脱敏证明：M13实际登记/执行记录是否可追溯；执行前来源证据是否存在、覆盖哪些时期/对象、保留与访问控制是否明确、可否证明不可逆覆盖。只取存在性/覆盖计数/缺证范围，不取原字符串或备份本体。单独受限材料审批、人工成本；真实完整可追溯才PASS，确认丢失FAIL，证据不足UNKNOWN。不得凭当前unknown数反推原值，也不运行恢复。

## 6. R4：精确Seed候选与范围外碰撞

### R4-A1 24候选点查聚合

以下24行由Seed的8个显式Product和固定后缀确定；不是生产数据或平台许可。预期Variant只从此常量集合构造，不从表扫描生成名单。

```sql
WITH expected(product_id, offer_id, suffix) AS (VALUES
 ('apple-iphone-16-pro','apple-iphone-16-pro-256GB-黑色-jd','jd'),
 ('apple-iphone-16-pro','apple-iphone-16-pro-256GB-黑色-tb','tb'),
 ('apple-iphone-16-pro','apple-iphone-16-pro-256GB-黑色-pdd','pdd'),
 ('apple-iphone-16','apple-iphone-16-256GB-黑色-jd','jd'),
 ('apple-iphone-16','apple-iphone-16-256GB-黑色-tb','tb'),
 ('apple-iphone-16','apple-iphone-16-256GB-黑色-pdd','pdd'),
 ('huawei-mate-70-pro','huawei-mate-70-pro-256GB-黑色-jd','jd'),
 ('huawei-mate-70-pro','huawei-mate-70-pro-256GB-黑色-tb','tb'),
 ('huawei-mate-70-pro','huawei-mate-70-pro-256GB-黑色-pdd','pdd'),
 ('huawei-pura-70','huawei-pura-70-256GB-黑色-jd','jd'),
 ('huawei-pura-70','huawei-pura-70-256GB-黑色-tb','tb'),
 ('huawei-pura-70','huawei-pura-70-256GB-黑色-pdd','pdd'),
 ('xiaomi-15','xiaomi-15-256GB-黑色-jd','jd'),
 ('xiaomi-15','xiaomi-15-256GB-黑色-tb','tb'),
 ('xiaomi-15','xiaomi-15-256GB-黑色-pdd','pdd'),
 ('xiaomi-redmi-k80','xiaomi-redmi-k80-256GB-黑色-jd','jd'),
 ('xiaomi-redmi-k80','xiaomi-redmi-k80-256GB-黑色-tb','tb'),
 ('xiaomi-redmi-k80','xiaomi-redmi-k80-256GB-黑色-pdd','pdd'),
 ('oppo-find-x8','oppo-find-x8-256GB-黑色-jd','jd'),
 ('oppo-find-x8','oppo-find-x8-256GB-黑色-tb','tb'),
 ('oppo-find-x8','oppo-find-x8-256GB-黑色-pdd','pdd'),
 ('vivo-x200','vivo-x200-256GB-黑色-jd','jd'),
 ('vivo-x200','vivo-x200-256GB-黑色-tb','tb'),
 ('vivo-x200','vivo-x200-256GB-黑色-pdd','pdd')),
checked AS (
 SELECT o.id IS NOT NULL AS present, o.source,
        coalesce(o.variant_id = e.product_id || '-256GB-黑色'
          AND v.product_id = e.product_id AND p.id = e.product_id
          AND v.storage = '256GB' AND v.color = '黑色'
          AND v.region = '国行' AND v.condition = '全新'
          AND o.offer_identity = 'legacy:' || e.offer_id AND o.url = '#'
          AND o.platform = CASE e.suffix WHEN 'jd' THEN '京东' WHEN 'tb' THEN '淘宝' ELSE '拼多多' END
          AND o.seller = CASE e.suffix WHEN 'jd' THEN '品牌旗舰店' WHEN 'tb' THEN '官方旗舰店' ELSE '百亿补贴' END
          AND o.title = CASE e.suffix WHEN 'pdd' THEN '正品补贴' ELSE '官方正品' END, false) AS tuple_matches
 FROM expected e
 LEFT JOIN public.offers o ON o.id = e.offer_id
 LEFT JOIN public.product_variants v ON v.id = o.variant_id
 LEFT JOIN public.products p ON p.id = v.product_id)
SELECT 'seed-exact-v1' AS rule_version, count(*) AS expected,
       count(*) FILTER (WHERE present) AS visible_present,
       count(*) FILTER (WHERE NOT present) AS missing_or_hidden,
       count(*) FILTER (WHERE present AND tuple_matches AND source = 'catalog') AS eligible,
       count(*) FILTER (WHERE present AND tuple_matches AND source = 'seed') AS already_seed,
       count(*) FILTER (WHERE present AND (NOT tuple_matches OR source IS NULL OR source NOT IN ('catalog','seed'))) AS conflict_or_skipped
FROM checked;
```

权限：offers(id,variant_id,offer_identity,url,platform,seller,title,source)、Variant(id,product_id,storage,color,region,condition)、Product(id)列SELECT及schema USAGE，不能因这些字段内部比较就批准导出业务行。P预算，1行；R0/R2先确认普通表、PK唯一性与有效索引，否则点查预算不成立。expected必须=24且分类合计=24；不符FAIL/停止。missing不造数据、冲突不回填、所有候选都合法也不代表可执行UPDATE；真实合法性与权限仍独立。RLS不完整时缺失/匹配计数整体UNKNOWN。

### R4-A2 宽指纹范围外命中（另批全表扫描）

```sql
WITH exact_ids(id) AS (VALUES
 ('apple-iphone-16-pro-256GB-黑色-jd'), ('apple-iphone-16-pro-256GB-黑色-tb'), ('apple-iphone-16-pro-256GB-黑色-pdd'),
 ('apple-iphone-16-256GB-黑色-jd'), ('apple-iphone-16-256GB-黑色-tb'), ('apple-iphone-16-256GB-黑色-pdd'),
 ('huawei-mate-70-pro-256GB-黑色-jd'), ('huawei-mate-70-pro-256GB-黑色-tb'), ('huawei-mate-70-pro-256GB-黑色-pdd'),
 ('huawei-pura-70-256GB-黑色-jd'), ('huawei-pura-70-256GB-黑色-tb'), ('huawei-pura-70-256GB-黑色-pdd'),
 ('xiaomi-15-256GB-黑色-jd'), ('xiaomi-15-256GB-黑色-tb'), ('xiaomi-15-256GB-黑色-pdd'),
 ('xiaomi-redmi-k80-256GB-黑色-jd'), ('xiaomi-redmi-k80-256GB-黑色-tb'), ('xiaomi-redmi-k80-256GB-黑色-pdd'),
 ('oppo-find-x8-256GB-黑色-jd'), ('oppo-find-x8-256GB-黑色-tb'), ('oppo-find-x8-256GB-黑色-pdd'),
 ('vivo-x200-256GB-黑色-jd'), ('vivo-x200-256GB-黑色-tb'), ('vivo-x200-256GB-黑色-pdd'))
SELECT count(*) AS visible_fingerprint_rows,
       count(*) FILTER (WHERE o.source = 'catalog') AS catalog_matches,
       count(*) FILTER (WHERE o.source = 'seed') AS seed_matches,
       count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM exact_ids e WHERE e.id = o.id)) AS outside_exact,
       count(*) FILTER (WHERE o.source = 'seed' AND NOT EXISTS
                         (SELECT 1 FROM exact_ids e WHERE e.id = o.id)) AS seed_outside_exact
FROM public.offers o
WHERE o.source IN ('catalog','seed') AND o.url = '#'
 AND ((o.platform = '京东' AND o.seller = '品牌旗舰店' AND o.title = '官方正品'
        AND o.id = o.variant_id || '-jd' AND o.offer_identity = 'legacy:' || o.variant_id || '-jd')
   OR (o.platform = '淘宝' AND o.seller = '官方旗舰店' AND o.title = '官方正品'
        AND o.id = o.variant_id || '-tb' AND o.offer_identity = 'legacy:' || o.variant_id || '-tb')
   OR (o.platform = '拼多多' AND o.seller = '百亿补贴' AND o.title = '正品补贴'
        AND o.id = o.variant_id || '-pdd' AND o.offer_identity = 'legacy:' || o.variant_id || '-pdd'));
```

权限：同R4-A1的offers字段，不读其他表；A预算，1行，可能全表扫描。包含seed是为了检查历史回填后线索，不代表重放M13，也不覆盖所有可能被改过指纹的历史行。outside>0为候选范围异常/FAIL待审，不能断言生产误标已发生；0仅表示当前可见宽指纹无集合外命中，不能恢复历史源或证明所有seed合法。全局完整性不明则UNKNOWN。

## 7. 审批分层、判定与当前阻塞

| 审批层 | 待批准编号/范围 | 不包含 |
| --- | --- | --- |
| R0元数据 | R0-02/03/04/05/07；R0-06须先确认平台表形状后审最终文本 | 任何业务聚合、控制台备份、修复migration history |
| 项目/备份人工证据 | R0-01与R0-08分别审批 | 密钥、备份本体、恢复、Storage或生产部署 |
| R1–R4元数据 | R1-M1至M4、R2-M1及R0-07限定复用 | 原始Policy/RPC执行、自动提权、业务读取 |
| R1–R4聚合 | R1-A1、R2-A1/A2、R3-A1、R4-A1/A2逐条列字段与预算批准 | AI正文、业务行、未知来源原文、自动加列或扩表 |
| 人工受限历史材料 | R3-E1及旧缓存来源存在性/覆盖摘要 | 原始记录下载、备份恢复和数据清理 |
| 非生产验证 | 独立合成Supabase栈、13份迁移重放/角色测试另批 | 生产快照或远程生产操作 |
| 生产变更 | 未来独立DDL/ACL/DML/部署审批 | 不能由本文件或只读审批自动获得 |

每条结果仅裁决该检查项。元数据缺失不自动证明生产漏洞，零计数不等于约束或可信来源已实现。R0通过不自动关闭四项P0；R1–R4静态SQL草案未经数据库解析/执行验证，不标“查询已验证”。目前全部执行项NOT RUN，四项生产P0 UNKNOWN，执行状态BLOCKED。

尚需确认：准确目标项目与生产属性、PG版本/管理表结构、可用最小只读通道、实际元数据/业务RLS可见性、批准的最终查询编号/文本、数值预算/窗口、受限输出位置/保留期、管理员脱敏材料来源。任何一项不足，不建立连接。不得自行启动K5-C2实际核验、K5-C3或K5-D。

## 8. 本轮文档验证边界

已完成本地13份文件清单、SQL引用的本地字段与常量集合、相对文档链接、只读语句形状、重复ID与敏感模式及Git diff的最终静态审查。项目依赖中未发现可直接复用的PostgreSQL解析器，未安装依赖；人工审查与文本检查不证明数据库语法、权限或执行行为。未连接数据库、未运行SQL解析器/查询、未跑迁移、tests或Build；未读取环境秘密。文档归档不改变DRAFT/NOT EXECUTED/BLOCKED状态，不是可自动部署的migration或批量执行文件；后续暂停重复规划，等待明确目标与逐条执行授权。
