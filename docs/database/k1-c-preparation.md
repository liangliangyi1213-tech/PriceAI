# K1-C：第二品类持久化准备与操作检查表

基线 `28de4bf`，准备于2026-12-09，隔离复验于2026-12-10。**未连接生产、未执行生产 migration、未启用品类。** Docker 29.8.0 / 独立 PostgreSQL 17.11 已完成下述核心数据库执行验证；完整 Supabase 栈及生产预检尚未完成，不能据此批准生产部署。

本文件是 K1-B [属性演进设计](../architecture/catalog-attribute-schema-evolution.md)的操作补充，不取代既有模型、Evidence、Provenance、Readiness 或 Sync Trust Gate。

## 1. 当前持久化与兼容性结论

仓库现有 13 份历史 migration、database.types、mapper/repository 已核读；本轮未核对远程 schema 或 migration tracking。

- Product 的 phone CHECK 保留；Variant 的手机必填列、成色/performance CHECK 及父外键保留。
- Offer ID、variant_id、offer_identity、nullable facts、source 不改变；历史价格和 AI cache 不更新。
- Price History/Insights 当前独立 Product/Variant 外键不能保证组合归属，预检必须检查。发现冲突停止，不在本轮修历史。
- 图片/事件的 Product/Variant 复合 FK、主图唯一性、append-only、镜像 job 和 ACL/RPC 均不修改。
- `mapCatalog()` 原先 `...product` 会把 SELECT * 的新字段带进旧 DTO；本轮改为显式旧字段白名单，原属性/Offer 行为保持。旧版本仍可能携带新列，但加法载体不含秘密、不改变现有字段；不应将携带视为已经消费/验证。新属性仅允许公开 Catalog 规格，不存凭据或原始响应。
- 继续只向旧应用返回手机。第二品类不能在解除 phone CHECK 后直接投入旧全目录 reader：必须先完成品类过滤/DTO 隔离、对应策略与部署兼容验证；本轮不改 repository 查询或消费者页面。

## 2. 本轮可审查的草案

- [加法 migration 草案](drafts/k1-c-attribute-carrier.draft.sql)：只给 products/product_variants 各加 nullable attributes JSONB、attribute_schema_version integer；无默认值。位于 docs，**不会被 Supabase CLI 自动部署**。
- 配对 CHECK：二者同时 NULL，或非 NULL 且 object/version=1。不接受数组、JSON null、半填或未实现版本。它只验证载体，不证明必需规格完整、真实 SKU 或事实用途。
- 保留 phone CHECK 和所有旧列约束；不 backfill、不 UPDATE 业务行、不开放服装、不新增持久表/函数/policy/grant，不改其他业务表。
- 显式事务；lock_timeout=3s、statement_timeout=30s。加列/校验需要短暂 ACCESS EXCLUSIVE 锁；大表验证扫描和超时须在隔离环境测量，不能承诺零停机。
- 重复应用预期 no-op：类型/nullable/default/generated 属性不符即拒绝；同名 CHECK 必须已验证、继承属性一致且表达式一致，否则停止，不 DROP/重建已有对象。创建无行的 session-local 临时探针，由同一 PG17 原生反解析并精确比较表达式，不抹去布尔括号；探针提交/回滚即移除，不是新业务表。重复性及反解析比较已在本轮 PG17.11 核心场景验证。
- 单步失败在同一事务内回滚；psql/runner 必须 ON_ERROR_STOP，错误后确认事务确已回滚，不盲目重试。不得把此草案混入现有历史 SQL 或用 repair 代替部署。

## 3. 回填计划与旧 writer 共存

`src/lib/catalog/attribute-backfill.ts` 仅准备纯数据补丁，**没有 writer、客户端、环境配置或自动执行入口**。复用 K1-B projection；只计划新增两列，不改变原 ID、价格、评分、销量、provenance 或历史。

NULL/NULL → 生成补丁；相同 v1 内容（忽略对象键顺序）→ no-op；半填、未知版本、冲突、不完整旧属性、缺失/重复/跨 Product Variant 快照 → blocked，全部返回空补丁。计划包含 ID、NULL 条件和旧字段精确值。

未来 writer 必须重新读实际行并在事务内执行全部 compare-and-set 条件；任何0行、归属变化或未知版本都停止/回滚，不能只按 id 更新。计划本身不提供并发执行保证。跨大批次不承诺全库单事务，需可审计批次状态与冲突队列，另行开发审批。

旧 writer 更新 legacy 字段时，本草案不会拦截；因此已写入 attributes 可能过期。当前消费者继续用旧 DTO，不能因载体存在就切换到 attributes；plan 的冲突检查可发现旧快照不同。启用属性权威读之前，必须部署可靠双写/受控写入或经审查的兼容机制并处理旧 writer 退出窗口。不能靠 K1-C 新增字段默认为事实。

## 4. 服装离线契约

`clothing-persistence-contract.test.ts` 定义 Product 款号、Variant 颜色/尺码/明确尺码体系，使用 K1-B 属性模型，不填容量或 performance。该 schema 仅存在于测试文件，不是运行注册。

缺少尺码体系、混入 phone.storage 时拒绝。服装保持 planned：matcher/variantEvidence/scorePolicy/aiFactsPolicy/catalogSyncPolicy 均未配置，live/ranking 关闭，运行属性入口拒绝。离线结构合法不等于供应端证据完整、可写 Offer 或可供消费者搜索。

## 5. 隔离本地执行方案（核心范围已执行）

[本地 SQL 验证脚本](drafts/k1-c-local-validation.sql)只能在全新独立 Postgres 17 容器的 Unix socket、数据库名 `priceai_k1c_validation` 中运行；拒绝已有 products。它重放5份相关核心 migration（含 nullable/provenance）及现有 SQL Seed，**不是全部13份 Supabase/Auth/Storage/图片 RPC 栈的重放证明**。后续还需要完整本地 Supabase 兼容重放。

脚本计划验证：草案执行两次；旧行剥除新增列后精确相等；旧 ACL/RLS/约束不变；旧应用缺省列 INSERT/UPDATE；半填/数组/JSON null/未知版本拒绝；phone 必填与 FK 不变；服装 category 仍不能写入。失败立即停止，不放宽约束。验证临时改动在独立测试事务回滚，最后保留容器供检查后清理。

Docker 启动后，人工确认没有同名容器再执行下面的**本地专用**命令。网络关闭、无端口映射；trust 仅限可丢弃容器内，绝不可用于生产或长期开发库。复制的是 migration/Seed/草案，不复制 .env.local、备份或凭据。

```powershell
docker run --detach --name priceai-k1c-validation --network none --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17
docker exec priceai-k1c-validation pg_isready -U postgres
# 仅在 pg_isready 成功后继续；失败先检查，不创建/覆盖现有开发库。
docker exec priceai-k1c-validation mkdir -p /workspace/docs/database /workspace/supabase
docker cp D:\Projects\PriceAI\supabase\migrations priceai-k1c-validation:/workspace/supabase/migrations
docker cp D:\Projects\PriceAI\supabase\seed.sql priceai-k1c-validation:/workspace/supabase/seed.sql
docker cp D:\Projects\PriceAI\docs\database\drafts/. priceai-k1c-validation:/workspace/docs/database/drafts
docker exec --user postgres priceai-k1c-validation createdb priceai_k1c_validation
docker exec --user postgres priceai-k1c-validation psql -X -v ON_ERROR_STOP=1 -d priceai_k1c_validation -f /workspace/docs/database/drafts/k1-c-local-validation.sql
# 验收并保存脱敏结果后，仅清理上述专用容器；不操作其他容器/卷。
docker rm -f priceai-k1c-validation
```

若首次 image 需要下载但没有网络/批准，停止并记录。PowerShell 每步必须检查退出状态；SQL 出错不能跳到“验证通过”。本轮已执行等价隔离命令，专用容器及临时数据已清理。

2026-12-10 已使用等价命令创建独立 `priceai-k1c-validation-1210` 容器（无网络、数据目录 tmpfs，无持久卷），不接触现有 supabase_* 容器。核心基线及草案两次执行通过，合成行数为 Product 8、Variant 8、Offer 24、History 15、Insight 1；旧值逐行精确比对、ACL/RLS/约束保护通过。脚本已增加非空合成 Insight、服装临时表往返，以及父归属/载体异常注入计数检查。PRE/POST SQL 本身为只读报告，仍需操作人判读，不能视为自动部署门禁。

真实执行修复：草案 IF 中 CASE 表达式须加括号；测试角色初始化改为仅缺失时创建，便于同一专用集群内重建空库；Docker 复制使用目录内容形式，避免重复复制嵌套 drafts。另在专用失败数据库中于 Product 加列后注入除零错误，连接退出后属性列计数为0，重新执行原草案恢复为4；同名 CHECK(true) 被拒绝且未覆盖；独立会话持锁时3秒超时，释放后成功重跑。仅证明小型合成数据行为，不证明生产大表锁时长或真实 writer CAS 并发。

本轮标准 build 在沙箱内外均报既有 Turbopack globals.css 子进程连接前退出错误，用户于2026-12-11明确确认本轮Windows标准构建成功，本次采用该证据；未修改配置。全量1054 passed/1 skipped，lint/typecheck/diff check通过。

## 6. 生产前检查表与只读 SQL

1. 独立授权只读核对目标项目/link、当前 schema/tracking/ACL/索引/trigger/RPC，与本草案逐项比较；不能把13份本地文件等同于远程13/13已登记。
2. 获得新鲜且已做隔离恢复演练的备份/恢复点，说明 public/auth/roles/Storage metadata/文件本体/项目配置/PITR 覆盖限制。逻辑备份不自动覆盖全部项目。
3. 运行并安全保存 [PRE-FLIGHT SELECT](drafts/k1-c-preflight.readonly.sql) 及 K1-B 精度/映射检查；半填、版本冲突、身份冲突先停止。记录行数、旧字段精确快照、约束/ACL/RLS/索引/trigger，不将真实数据存 Git。
4. 两次本地草案执行、失败原子性、同名不兼容对象停止、CAS并发冲突及完整 Supabase 栈/seed 重放均需数据库实际证明；重复执行、失败回滚、同名约束及锁超时已取得核心场景证据；实际 writer CAS 与完整 Supabase 栈重放仍未取得，不以 TS 测试补位。
5. 确认没有并发 DDL/自动数据库部署，选择维护窗口及锁预算。已部署旧/新 reader 均不把新载体当已验证事实，不启用服装。
6. 将通过验证的草案提升为**新的 forward migration**（版本号另定），核对 dry-run 仅此版本；本轮不新建正式 migration、不执行 CLI push/repair。
7. 明确批准目标、SQL内容、备份与回退方式后才可生产执行。执行后运行 [POST-FLIGHT SELECT](drafts/k1-c-postflight.readonly.sql)，对照精确快照；任何价格/source/hash/行数/身份/权限变化都视为异常，停止后续动作。

本轮没有执行上述生产 SQL。新增载体不能用于保存 raw response、平台 token、URL query 或个人资料。

## 7. phone 约束解除与恢复顺序

本草案**不解除** phone 限制。未来顺序依照 K1-B 设计：对应子类目策略/属性版本与证据通过 → reader隔离/旧版本兼容 → Product `(id,category)` UNIQUE → Variant category 确定性回填及复合 FK/索引 → 验证手机条件完整性 → 逐步允许非手机专用列 NULL → 最后只扩明确获批子类目的 whitelist。实际版本化属性 DB 验证或等价受控写入边界必须先完成；来源授权/Offer gate 另审。

加法阶段故障：事务失败回滚；提交后优先回退代码、继续 legacy reader，保留 nullable 新列，停止新 writer。不 DROP 数据、不重建旧表、不重置数据库。属性回填若曾执行则先停写并对照快照处理，不能清空所有属性假装回滚。

第二品类已持久化后不能直接恢复全库 phone CHECK/手机 NOT NULL；停止该类目写入，使用兼容 reader/phone过滤，保留数据并做 forward 修复或批准的恢复演练。旧 Offer/Price History/Insight 内容保持原义；真正切换 AI 属性时单独处理 facts hash 版本，不更新历史缓存伪造事实。

K1-C 当前完成：TS 兼容修复、纯回填准备与服装离线反例、草案/预检/后验/本地验证脚本与本检查表。另已完成核心隔离数据库执行、失败回滚/恢复及锁超时验证。未完成：生产规模锁评估、真实 writer CAS、完整 Supabase 重放、远程核对/备份/批准及任何第二品类上线。K2-A 可独立复用契约做离线策略；生产持久化仍被上述依赖阻塞。
