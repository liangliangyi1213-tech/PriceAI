# K1-B：通用属性的数据库演进设计

日期：2026-12-09；代码起点 `889b087`。**仅设计，未新增 migration、未执行 SQL、未连接远程 Supabase。** 以下 schema 事实来自仓库 13 份 migration 与数据库类型，不是当前远程 introspection 结果。实施前须重新核对远程 schema、tracking、ACL、数据分布与恢复点。

## 1. 当前约束及依赖

| 对象 | 仓库中的事实 | 演进影响 |
| --- | --- | --- |
| products | `category CHECK(category='phone')`；specs 为默认 `{}` 的 JSONB 展示字符串 | specs 不是已验证结构化属性，不能自动解析为匹配证据 |
| product_variants | storage/color/region/condition/performance 必填；condition 三值 CHECK、performance 整数 0～100；product_id FK；`UNIQUE(product_id,id)` | 非手机不能填假容量/成色/performance 来满足约束；现有复合键必须保留 |
| offers | variant_id FK；offer_identity UNIQUE；外部 Product/SKU ID 独立；四个事实 nullable，source whitelist/default unknown | 沿用，不在属性演进中改价格、来源、指标、审核和写入准入 |
| price_history | Product 与 Variant 各自 FK；来源 whitelist/default unknown；独立价格序列 | ID 不重建，价格/时间/source 不回填为“更可信”；现有独立 FK 未在 DB 层保证 Product/Variant 对应关系 |
| product_insights | Product/Variant 各自 FK；`UNIQUE(product_id,variant_id,facts_hash)` | 同样需要关联一致性预检；当前 facts 仍为手机，K1-B 不改 hash 或 cache |
| images/events/jobs | 图片及事件使用 `(product_id,variant_id)` 复合 FK；主图唯一索引、append-only 事件、service-role 权限与 RPC 已有 | 原 ID、复合键、生命周期、ACL、Storage 和 RPC 全部保留 |

`database.types.ts`/`types/catalog.ts` 和 `mapCatalog()` 仍是旧手机读模型。repository 当前全目录三表读取，详情亦复用全目录。因此数据库允许第二品类之前，必须先部署能隔离未支持行的 repository/DTO；仅扩 TS union 或放宽 category CHECK 会让旧应用读取不兼容数据。

## 2. 本轮 TypeScript 契约及选择

- `catalog-attributes.ts`：Product 与 Variant 两个属性集合、版本号、五类值和显式 unknown/not_applicable/conflict。Offer 复用现有模型，不复制来源/事实政策。
- `attributes.ts`：定义局部形状校验与明确单位等价；它不产生 variantId、匹配证据或事实授权。数量是正十进制字符串，最多18位整数/9位小数，BigInt 有理数运算；不接受指数、逗号、隐式单位或舍入。GB/TB 不自动换算身份。
- `phone-attributes.ts`：现有注册表选择手机 schema v1。完整型号属于 Product；容量/颜色/地区/成色属于 Variant。performance 单独留在 phone_v1 算法输入中，不是通用规格或平台事实。原 ID/Offer/source/null 保留，非法/缺失值不补齐。
- 食品、服装、美妆仅在离线测试中声明示例定义。局部校验能说明结构可表达；运行入口仍拒绝 planned/all/unknown，不能启用 matcher、Score、AI、Sync 或消费者页面。
- 不将 `specs` 文本、商品标题、单 Variant、相等数量或完整属性自动升级为供应端结构化 SKU 证据。现有 Evidence/Trust/Readiness gate 保持独立且未修改。

推荐未来采用**受版本约束的 JSONB 属性载体 + TS 品类定义**，暂不引入 EAV 表、动态后台 schema 编辑器或全新搜索基础设施。JSONB 不能自由透传：新 writer 必须按已启用 schema/version 校验，DB 要有形状/版本约束；需要正式写第二品类前补 DB 验证器或等价受控写入边界，并独立验收。K1-B 的形状校验本身不替代该边界。

## 3. 分步 forward 方案（每步均需单独批准）

### 3.1 加法载体，继续只允许 phone

在 products 和 product_variants 各增加 nullable `attributes jsonb`、`attribute_schema_version integer`。无默认 `{}` 或默认 v1，避免把未投影的旧行解释成完整新规格。

建议约束草案（不是可执行 migration）：

```sql
-- 两张表分别添加对应列/唯一命名 CHECK；此处只表达约束语义。
CHECK (
  (attributes IS NULL AND attribute_schema_version IS NULL)
  OR (attributes IS NOT NULL AND attribute_schema_version IS NOT NULL
      AND jsonb_typeof(attributes) = 'object' AND attribute_schema_version > 0)
)
```

保留旧 phone CHECK、所有旧列/NOT NULL、全部 FK/UNIQUE/RLS/ACL/trigger/RPC。已有 `SELECT *` mapper 不会主动消费新列；新增字段不会使旧页面切换模型。此时不持久化第二品类。

### 3.2 手机回填与双读核验

先导出本地验证输入，通过与 `projectLegacyPhoneProduct()` 一致的确定性规则生成补丁；只读取明确的 legacy 字段，容量仅接受合法 GB/TB 表达，不从标题或 specs 提取。逐行验证 Product/Variant/Offer 归属与属性完整性。

写入必须有 `attributes IS NULL AND attribute_schema_version IS NULL` 条件，并比较旧字段快照，防止覆盖并发更新。任意半填、非法或冲突行停止并报告，不用 `{}`、0 或“未知”补齐。非空 v1 校验一致即 no-op，非空不一致进入冲突报告，不覆盖；未知版本不降级。

回填只改变新增属性列，禁止修改 ID、旧手机字段、Offer、历史数值、来源与图片。完成后验证旧字段与新属性逐项一致、行数和约束不变。大目录分批、限制锁时长，记录聚合成功/跳过/冲突，不记录商品响应或秘密。

读路径采用：受支持且版本有效的新属性 → 手机兼容投影；新属性存在但非法/与旧字段冲突时报告数据错误，不默默选择一个值。仍由旧手机模型服务当前页面；真正切换 reader/writer 需要独立代码任务。双写失败必须同事务回滚，不先写一半。

### 3.3 为第二品类解除手机专用必填（尚未授权实施）

先完成对应 K2 策略、版本验证器、DTO 隔离与授权；默认仍关闭新品类。给 product_variants 引入受控 category 列（从父 Product 确定性回填），以 `(product_id,category)` 复合 FK 引用 products 的相应 UNIQUE 键；保留原 `(product_id,id)` 键及所有图片引用。这样能使用本行条件 CHECK，而不是在 CHECK 中查询另一张表。

顺序：Product 新复合 UNIQUE/必要索引 → Variant category 回填与一致性验证 → category NOT NULL 与复合 FK（可先 NOT VALID 再 VALIDATE）→ 添加并验证手机条件完整性 CHECK → 才 DROP 旧手机专用列的 NOT NULL → 最后扩 Product category whitelist 至**已批准的精确子类目**。不一次开放所有 planned。现有 condition/performance 值域 CHECK 可保留（NULL 自然通过），phone 条件 CHECK 必须显式要求非 NULL，避免 SQL 三值逻辑绕过。

非手机旧专用列应为 NULL，不能假造手机规格；各品类 attributes/version 必须完整合法。上线前须证明当前/回退应用不会加载非手机到旧 DTO。新写入需受品类开关约束，并继续通过 SKU/Provenance/Sync gate；不能将 K1-B 投影当作正式写入许可。是否需要额外 DB 触发器校验版本化属性，在对应子类目阶段给出具体实现与测试，不在本轮预造通用 RPC。

### 3.4 AI/历史兼容

Price History 保留原引用、价格、条件语义与 provenance；通用价格模型属 K2-B。AI 属性真正被纳入 ProductFacts 时，必须将属性定义版本、readiness/provenance 及事实值纳入 hash，展示标签不入 hash；不更新历史 cache 内容或伪造新事实。该切换属 K2-C，本轮现有 hash 完全不变。

## 4. 幂等、回退与恢复

新增列前精确核对远程同名对象/类型；不能仅用 IF NOT EXISTS 掩盖不兼容 schema。forward migration 包含显式事务，DDL/约束失败整步回滚；大表分批回填作为独立可恢复任务，不声称全部批次同一事务。

加法阶段优先回退代码：停止新 writer、继续旧手机 reader，保留新列及已验证回填，不 DROP 数据。双写启用后回退也必须维持一致性保护。第二品类已写入后，不能直接恢复 `category='phone'` 和手机列 NOT NULL；停止该来源/品类，使用兼容 reader 或 phone 过滤读视图，保留数据并用 forward 修复；需要灾难恢复时使用经验证的备份及明确维护窗口。禁止通过 DELETE 非手机数据来“回退”。

生产动作前必须记录恢复覆盖范围：逻辑备份不等于完整项目/PITR，Storage 文件本体另计。本轮没有创建或验证新的备份。不要修改历史 migration 或自动 repair tracking。

## 5. 只读验证 SQL（仅供后续批准后运行）

### 当前预检：不依赖新增列

```sql
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('products','product_variants','offers','price_history','product_insights')
ORDER BY table_name, ordinal_position;

SELECT c.conrelid::regclass AS table_name, c.conname,
       pg_get_constraintdef(c.oid) AS definition, c.convalidated
FROM pg_constraint c
WHERE c.conrelid IN ('public.products'::regclass,'public.product_variants'::regclass,
  'public.offers'::regclass,'public.price_history'::regclass,'public.product_insights'::regclass)
ORDER BY table_name, c.conname;

SELECT category, count(*) FROM public.products GROUP BY category;
SELECT source, count(*) FROM public.offers GROUP BY source;
SELECT 'products' AS relation, count(*) FROM public.products
UNION ALL SELECT 'variants', count(*) FROM public.product_variants
UNION ALL SELECT 'offers', count(*) FROM public.offers
UNION ALL SELECT 'history', count(*) FROM public.price_history
UNION ALL SELECT 'insights', count(*) FROM public.product_insights;

SELECT count(*) AS invalid_legacy_phone_variants
FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
WHERE p.category = 'phone' AND (
  v.storage IS NULL OR v.storage !~ '^[0-9]+([.][0-9]+)?[[:space:]]*(GB|TB)$'
  OR nullif(btrim(v.color),'') IS NULL OR nullif(btrim(v.region),'') IS NULL
  OR v.condition IS NULL OR v.condition NOT IN ('全新','二手','官翻')
  OR v.performance IS NULL OR v.performance NOT BETWEEN 0 AND 100);
-- 此 SQL 仅粗筛；容量为0、精度及完整映射仍须由投影校验，不以正则替代。

SELECT 'history' AS relation, count(*) AS mismatched_parent_count
FROM public.price_history h JOIN public.product_variants v ON v.id = h.variant_id
WHERE h.product_id <> v.product_id
UNION ALL
SELECT 'insights', count(*)
FROM public.product_insights i JOIN public.product_variants v ON v.id = i.variant_id
WHERE i.product_id <> v.product_id;

SELECT 'variants' AS relation, count(*) AS orphan_count
FROM public.product_variants v LEFT JOIN public.products p ON p.id = v.product_id WHERE p.id IS NULL
UNION ALL
SELECT 'offers', count(*) FROM public.offers o
LEFT JOIN public.product_variants v ON v.id = o.variant_id WHERE v.id IS NULL;
```

行数、ID/归属、旧字段快照和 Offer/History 值需保存在仓库外安全验证包，用于部署后精确比较；不能只凭同总数证明没有改价格。任何关系冲突先停止，不在属性 migration 顺便修历史归属。

### 仅在载体与回填阶段后：验证新增列

```sql
SELECT 'products' AS relation, attribute_schema_version, count(*)
FROM public.products GROUP BY attribute_schema_version
UNION ALL
SELECT 'variants', attribute_schema_version, count(*)
FROM public.product_variants GROUP BY attribute_schema_version;

SELECT count(*) AS product_model_mismatch
FROM public.products
WHERE category = 'phone' AND (
  attribute_schema_version IS DISTINCT FROM 1
  OR (attributes #>> '{phone.model,state}') IS DISTINCT FROM 'known'
  OR (attributes #>> '{phone.model,kind}') IS DISTINCT FROM 'string'
  OR (attributes #>> '{phone.model,value}') IS DISTINCT FROM name);

SELECT count(*) AS variant_projection_mismatch
FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
WHERE p.category = 'phone' AND (
  v.attribute_schema_version IS DISTINCT FROM 1
  OR (v.attributes #>> '{phone.color,value}') IS DISTINCT FROM v.color
  OR (v.attributes #>> '{phone.region,value}') IS DISTINCT FROM v.region
  OR (v.attributes #>> '{phone.condition,value}') IS DISTINCT FROM v.condition
  OR (v.attributes #>> '{phone.storage,amount}') IS DISTINCT FROM
     regexp_replace(v.storage, '[[:space:]]*(GB|TB)$', '')
  OR (v.attributes #>> '{phone.storage,unit}') IS DISTINCT FROM substring(v.storage FROM '(GB|TB)$'));
```

最后一个查询只适用于已通过投影的标准化旧容量文本；非标准格式单独标记，不修改旧值让 SQL 通过。还须对全部回填重新跑 TS schema 校验（含 state/kind、未知键、精度、必需字段和版本），对照迁移前快照确认 ID、Offer/历史价格/source、RLS/ACL/FK/UNIQUE/主图约束完全未改变。全部 SQL 为 SELECT，不会执行回填或 DDL。

## 6. 完成范围及后续

K1-B 完成的是纯 TS 契约、显式手机只读投影、离线其他品类表达和本设计。未实现数据库载体/回填、生产双写、消费者切换、通用 Matcher、单位价格、品类评分/AI。

建议 K1-C 独立负责上述加法数据库方案的只读现状核对、正式 migration 设计与本地重放；它不是已批准的远程执行。K2-A 可基于本轮 TS 契约进行离线策略开发；真实第二品类持久化仍依赖 K1-C 与对应 K2/K3 授权/证据，页面开放依赖 K4。未知/planned 状态不会因本设计自动变 supported。

K1-C 准备阶段的加法 SQL 草案、只读预检/后验、隔离本地验证脚本及审批/恢复检查表见[持久化准备](../database/k1-c-preparation.md)。本轮未执行 SQL；它是操作补充，不改变以上演进顺序。原 mapper 的 Product 展开已在 K1-C 改为旧字段白名单，避免新增属性列泄漏；旧业务仍不消费新载体。
