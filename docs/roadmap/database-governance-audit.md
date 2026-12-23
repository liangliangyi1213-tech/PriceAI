# 2K-5-C 本地数据库与Migration治理盘点

## 结论与证据等级

基线8a4a323aa7ec7843160dac2aa35c78e55627f143。开工工作区干净；本轮GitHub ls-remote实际返回同一SHA，本地/远程基线一致。只读本地SQL、类型与调用代码；没有数据库连接、SQL执行、Docker重放、Storage或真实业务请求。本轮只修改文档，不开始5-D。

**真实生产MVP仍NOT READY。** 以下对象/权限均是本地文件定义，不是生产快照。生产schema、migration history、实际Grants/RLS、备份、角色属性和Storage配置全部UNKNOWN。用户历史提供的nullable/source迁移后24 seed offers、15 seed history等结果是历史验收摘要，不证明当前状态或13/13版本已登记。

历史本地证据见[已有K1-C准备与执行记录](../database/k1-c-preparation.md)：5份核心迁移/草案曾在隔离PostgreSQL17.11验证，含事务失败、约束、重复保护、恢复和锁超时；**不是全部13份Supabase迁移重放**。本轮未重新运行，也没有生产备份恢复证明。

## 1. 本地对象、应用依赖及身份约束

迁移编号M01–M13见下一节。类型在src/lib/supabase/database.types.ts，为仓库维护的Row接口，不是本轮由生产自动生成。生产结构、数值返回类型及默认值必须另核对，TS编译不能证明schema一致。

| 对象/用途 | 本地主键/外键/唯一性 | 关键索引/查询 | 本地权限与实际读写入口 | 首发需要 |
| --- | --- | --- | --- | --- |
| public.products（M01） | text PK id、UNIQUE slug；category CHECK=phone；specs jsonb默认{} | category；Catalog按三表select加载 | anon/authenticated只读policy；catalog/repository.ts读；Seed/受信任维护可写，无消费者写入口 | 是 |
| public.product_variants（M01/M06） | text PK；product_id FK products CASCADE；UNIQUE(product_id,id)；手机storage/color/region/condition/performance非空，performance 0–100 | product_id；按商品分组、规格身份验证 | 同Catalog公开读；seed/维护写 | 是 |
| public.offers（M01/M04/M13） | text PK；variant_id FK CASCADE；offer_identity NOT NULL UNIQUE；price>=0、original>=price、rating 0–5、sales>=0、confidence 0–1；四事实nullable；source七值白名单默认unknown | (variant_id,price)、variant_id、(platform,external_variant_id)、last_seen_at | 公开只读；catalog-sync/repository.ts服务角色upsert，按offer_identity冲突键；原语不是独立准入入口 | 是（已收录报价） |
| public.price_history（M03/M13） | UUID PK；product_id和variant_id独立FK CASCADE，**无二者复合归属FK**；price>=0、currency三位大写；source白名单/unknown | (variant_id,recorded_at DESC)、(platform,recorded_at DESC) | 公开读；price-history/repository.ts与Sync服务角色insert；无SKU证据表/Offer FK或快照去重唯一约束 | 展示既有历史时需要；缺数据可中性降级 |
| public.product_insights（M02） | UUID PK；Product/Variant独立FK CASCADE，**无复合归属FK**；UNIQUE(product_id,variant_id,facts_hash)，hash格式CHECK；insight任意非空jsonb，model非空 | (variant_id,created_at DESC)；三键命中 | anon/authenticated SELECT及INSERT，policy USING/WITH CHECK(true)；AI repository以publishable客户端ignoreDuplicates upsert | 启用当前持久化AI缓存时需要；高优先级权限风险 |
| public.catalog_sync_runs（M05） | UUID PK；无业务FK；状态/计数/时序CHECK | started_at、platform+started、status+started | anon/auth无权限/policy；run-repository服务角色写批次开始/结束/失败；dry-run也写审计 | 首版浏览不必；启用Sync时需 |
| public.product_images（M06/M09/M12） | UUID PK；Product FK CASCADE、(product_id,variant_id)复合FK CASCADE；target/主图/审批/HTTPS/hash/Storage成对等CHECK；identity不可变、生命周期trigger | 产品/Variant唯一approved primary、活动来源去重、Storage路径唯一、审核队列、复合FK等 | PUBLIC/anon/auth撤权，service_role SELECT/INSERT/UPDATE/DELETE；图片repository及管理员服务读写；消费者通过服务端解析approved图，失败legacy/none | 可选；生产隔离读取失败已有降级 |
| public.product_image_primary_events（M07/M12） | UUID PK；Product/复合Variant/旧新图均RESTRICT；目标归属trigger；UPDATE/DELETE拒绝 | 产品/Variant时间、旧/新图、复合FK | 仅service_role SELECT/INSERT，append-only审计；promotion RPC事务内写 | 启用图片治理时需要 |
| public.product_image_mirror_jobs（M11/M12） | UUID PK；image/event FK RESTRICT；UNIQUE(primary_event_id)；身份trigger、状态/重试/时间CHECK | 到期claim、stale processing、image_id | 仅service_role SELECT/INSERT/UPDATE；mirror-job-repository/RPC/worker写状态，无公开policy | 首版非必需，不得默认启用镜像 |
| storage.buckets/catalog-images（M10） | bucket id；M10 UPSERT会覆盖既有public/尺寸/MIME设置 | public=true、10MiB、jpeg/png/webp | 公共对象URL读取与表RLS不同；本地未新增storage.objects上传/改删policy，服务角色经mirror-storage/GC操作 | 仅实际使用Storage图时；不等于已有合法图片或对象存在 |
| auth及平台自带schema | migrations未自建auth用户/登录表；不能推定平台默认角色/策略 | Supabase托管对象非本地完整schema | 本地config启用相关服务不证明生产权限；图片管理员有应用级secret/cookie鉴权，不等于数据库用户RLS | 需核实实际部署依赖，非用户账号功能已上线 |

Compare选择存URL，无独立Compare表；Score为运行时计算，无Score表；K2-B Price Observation及SKU evidence是领域对象，**没有独立durable价格观察/SKU证据表**。Offer持久化外部ID、价格、source但不存完整结构化SKU proof/资格决策。product_images.match_evidence是图片匹配证据，不是Offer证据。AI v2 admission在应用facts/hash中，并非数据库对jsonb强制验证。

函数/触发器：enforce_product_image_lifecycle、enforce_product_image_primary_event_target、reject_product_image_primary_event_mutation、validate_product_image_mirror_job_identity；RPC promote_product_image_primary（M08）和claim_product_image_mirror_job（M11）。均见本地SQL的SECURITY INVOKER，不是SECURITY DEFINER授权通道。RPC EXECUTE仅授service_role；trigger functions撤PUBLIC执行。promotion锁目标行并写事件，claim使用SKIP LOCKED及租约状态更新；并发性能不能由文本或小样本证明。

## 2. 按实际文件名排序的13份正式迁移

完整路径前缀supabase/migrations/；版本号不重复，顺序如下。多数CREATE TABLE/policy/trigger并非可任意重跑，必须依靠migration history按版本一次执行。IF NOT EXISTS或CREATE OR REPLACE只保护部分语句，不证明整份幂等。

| ID/文件 | 依赖及改变 | 静态风险/兼容与重复执行 |
| --- | --- | --- |
| M01 20260902000000_create_catalog.sql | 建Product/Variant/Offer、FK/索引、公开读RLS | 非幂等；phone和必填手机列限制第二品类；CASCADE删除不可简单逆转 |
| M02 20260904000000_create_product_insights_cache.sql | 依赖M01，建AI缓存和读/插入policy | 匿名可插jsonb；业务准入不在DB，需权限核验；不是全表可信缓存证明 |
| M03 20260905000000_create_price_history.sql | 依赖M01，历史及公开读 | 独立FK不验证Product/Variant归属；无快照唯一性 |
| M04 20260906000000_add_catalog_sync_offer_identity.sql | Offer增external IDs/identity/source/last_seen；回填legacy:id | 删除原platform whitelist、source初始默认catalog；回填和NOT NULL/UNIQUE需审计已有行；ADD CONSTRAINT非幂等 |
| M05 20260907000000_create_catalog_sync_runs.sql | 内部审计表和RLS | 无public policy；service_role实际grants依赖环境默认权限，需远程核实 |
| M06 20260912000000_create_product_images.sql | 依赖M01，Variant复合unique、图表/索引/生命周期 | 状态与证据检查并不证明授权；建立唯一/约束可能因既有冲突失败；首图插入必须candidate |
| M07 20260912010000_create_product_image_primary_events.sql | 依赖M06，append-only审计 | RESTRICT可阻止商品/图删除，需显式下架/保留策略而非直接删 |
| M08 20260912020000_add_product_image_review_promotion_rpc.sql | 依赖M06/07，提升/替换/回滚RPC | invoker+service EXECUTE；操作审计与锁需兼容，函数替换改变后续行为 |
| M09 20260914000000_add_product_image_mirror_metadata.sql | 图片MIME/宽高/检查时间 | 加列/按名称判约束已有；同名不同定义可能被跳过，不能当drift验证 |
| M10 20260915000000_create_catalog_images_storage_foundation.sql | 依赖Supabase storage schema，建公共bucket | ON CONFLICT覆盖public、大小、MIME设置；普通PG不带storage，核心5份验证未覆盖此依赖 |
| M11 20260915010000_create_product_image_mirror_jobs.sql | 依赖M06/07，job/身份trigger/claim RPC | job UNIQUE、RESTRICT、SKIP LOCKED；租约重试和工作流一致性需实际环境验证 |
| M12 20260920135304_govern_catalog_image_table_privileges.sql | 收窄event/job service grants，加复合FK索引 | 改权限可能使旧工具失效；不可把此收窄推及其他表，IF NOT EXISTS不校验索引定义 |
| M13 20261206122826_make_offer_facts_nullable_and_add_history_provenance.sql | 事务内来源归一/seed backfill，四字段nullable，默认unknown，History source与CHECK | **覆盖性数据变换**；仅此文件显式BEGIN/COMMIT，ADD列/约束非幂等，禁止直接重跑修复tracking |

M13实际SQL先对所有offers.source做lower/btrim并将不认识的值改unknown，再按source=catalog、url=#、平台+seller+title+id=variant后缀+offer_identity=legacy:id组合回填seed；不是只凭平台或URL，但**未限定24个exact Offer IDs**，未来碰巧满足指纹的真实记录仍有风险，不能泛化再用。History按15个精确(product,variant,platform,external_offer_id)元组识别seed，其余unknown；不更新price/original_price/recorded_at/platform/external_offer_id。旧未知source原字符串被覆盖后无法由新值恢复，必须有执行前审计/备份，不把“降为unknown”称为无信息损失。

四个DROP NOT NULL保留rating/sales非NULL范围CHECK（SQL NULL使CHECK自然不拒绝）；M01未定义rating/sales的0默认或shipping/warranty占位默认。source NOT NULL仍在。DB允许price=0，K2-B要求有效正价，两层严格度不同；currency正则不等于应用支持所有币种。

除M13外，不能仅凭文件断言多语句完整原子性：需确认实际Supabase runner版本和事务行为、保存执行日志，在隔离全栈证明中途失败恢复。本轮未执行任何迁移。历史生产执行/登记与当前状态均未独立确认；不把本地排序等同生产migration history。

K1-C加法草案在docs/database/drafts/k1-c-attribute-carrier.draft.sql，**不在正式迁移目录**：Product/Variant各加attributes和attribute_schema_version，nullable、无默认、成对/版本等CHECK；显式事务、超时和锁，检查同名不兼容对象；不解锁phone、不改旧ID/价格/source/hash。纯回填计划器attribute-backfill.ts没有DB writer。重复保护/失败回滚的核心合成验证已有记录，生产规模锁时长、writer CAS和完整Supabase重放仍未验证。不得误把草案算成第14个已部署版本。

## 3. 数据资格：数据库强制与应用检查分开

| 边界 | 数据库已有 | 应用已有/仍缺少什么 |
| --- | --- | --- |
| 身份 | Offer→Variant→Product链FK；图有复合FK | cache/history是独立FK，不能约束相同Product；应用读取/写入需归属检查，需隔离反例与远程存量聚合审计 |
| 参考与SKU | offers外部ID及identity；无完整proof持久化CHECK | product_only在Sync runner/service拒绝，完整SKU/绑定价/品类/来源由Gate检查；service role直接写仍是受信任原语，DB不识别title_only |
| 不同价格用途 | numeric/CHECK只能保证部分范围 | K2-B逐用途、当前Variant、条件价、时间、来源判断，uses.compare/score/ai互不替代；不在SQL强制 |
| Score/AI | DB没有Score公式或readiness策略；insight jsonb不校验admission | 正式scoreCatalogVariant、K2-C、AI v2 hash及读前gate；缓存读取有parseProductInsight结构校验，但不证明写入者可信或内容真实 |
| NULL与映射 | rating/sales/shipping/warranty nullable | mapper保留null，rating按非null Number，originalPrice null→undefined，source normalize；合法数字不自动ready |
| 来源 | 七值whitelist/default unknown，历史独立source | whitelist不证明verified/live真实性；Sync writer只映射mock或platform_sync，不由平台名升级；mock/seed免责声明和Legacy兼容是应用规则 |
| 测试 | seed.sql含演示行；无DB“禁止fixture”的通用约束 | E5预览production拒绝、守护标记、环境白名单、DB/Sync短路；不得把seed/reset用于生产初始化，service role仍有写演示值的技术能力，不作绝对不可写承诺 |
| 删除/下架/撤销 | 产品下游CASCADE与事件/job的RESTRICT并存 | 无统一Product/Offer下架/授权撤销软删除列或自动TTL清除；last_seen_at不是下架策略，facts hash不是主动撤销所有缓存/对象；需明确服务、缓存、图片/历史保留及授权删除流程 |

## 4. 权限、RLS、环境及Storage边界

- anon/authenticated：本地Catalog与History公开SELECT；无消费者Catalog写policy；product_insights额外公开INSERT且WITH CHECK(true)，没有按主体或可信writer限制。Grants和RLS须同时满足，**开RLS不等于私有或可信**。缓存upsert使用getSupabase（publishable），ignoreDuplicates=true只用于冲突忽略，不是权限/内容验证。
- 服务角色：catalog-sync/write-client.ts及price-history/write-client.ts用SUPABASE_SERVICE_ROLE_KEY，server-only且缺配置拒绝。角色在Supabase中的实际BYPASSRLS及对象grants需另核对；受信任客户端不能替代授权审批。图片读/管理员/镜像/GC也复用该writer，职责不只是商品Sync。
- 管理入口：catalog-sync/admin-handler.ts在production直接403；图片管理应用层PRICEAI_ADMIN_SECRET/session/cookie见src/lib/admin/catalog-image-auth.ts和actions。它不是Supabase用户登录RLS，不能由“有管理员页面”证明端点、cookie或service key生产配置安全。
- 环境变量只记录名字：NEXT_PUBLIC_SUPABASE_URL为目标地址，NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY为公开访问身份，SUPABASE_SERVICE_ROLE_KEY为服务端特权写入，PRICEAI_ADMIN_SECRET为图片管理认证；OPENAI_API_KEY用于模型非数据库凭据。未读取实际值，也未核对部署中的存在/权限。
- Storage bucket设public=true，公共资源下载与storage.objects访问策略是不同层。M10没有建立object写policy；不能据此认定生产无额外policy，也不能把图片元数据私有推成对象不可公开。图片展示权利、远程URL合法性、对象存在及GC安全都另验。
- supabase/config.toml仅本地：public/graphql_public暴露、PG17、max_rows=1000、seed.sql重置路径及Auth/Storage设置；auto_expose_new_tables为注释默认线索，不能证明实际角色默认grants。没有本地自建auth.users或终端用户所有权策略的迁移；Supabase托管Auth/schema不在13文件中完整定义。

## 5. 主要治理风险与发布条件

| ID/级别 | 本地证据与影响 | 责任/可验证关闭条件 | 是否阻止离线演示/生产 |
| --- | --- | --- | --- |
| DB-P0-01 schema drift/history未知 | 13文件、手写Row类型与远程无现状比对，历史成功不能证明当前版本 | 独立授权远程只读；逐对象/定义/权限/版本差异报告，确定目标SHA及旧版本兼容 | 否 / 是 |
| DB-P0-02 缓存公开插入 | M02 grants+WITH CHECK(true)，JSON内容/归属不强制，不把facts hash当秘密或写入认证 | 核实现网ACL/RLS、评估可信写入与旧缓存来源；如需整改另立forward migration/最小代码任务及回归，不在本轮实施 | 否 / 开放生产AI缓存前是 |
| DB-P0-03 身份关联与受信任写入 | cache/history独立FK、Offer无durable完整SKU proof，DB不强制领域gate | 存量只读聚合反例、隔离负向测试、受信任writer清单和审批；必要复合约束须先审计回填/兼容/锁预算 | 否 / 未有完整性证据不放行相应生产路径 |
| DB-P0-04 来源覆盖/误判 | M13全表规范化丢失旧source、非exact Offer指纹；历史source赋unknown | 保存历史执行前材料/审计；当前分布和指纹碰撞聚合，不无条件重跑；后续修复需新版本及备份 | 否 / 相关变更与来源真实性未明时是 |
| DB-P0-05 全栈/访问控制证据 | 仅5核心验证，Storage/roles/全部13份重放待补；生产grants/bucket未知 | 完整隔离Supabase栈重放、角色/RPC/Storage核验与目标部署审批 | 否 / 是 |
| DB-P1-01 备份/恢复 | 无本轮生产备份、PITR、真实恢复报告；核心合成恢复不等价 | 发布前定义RPO/RTO、加密受限备份、独立环境恢复验证与负责人签结 | 否 / 发布前必需，破坏性变更无恢复点不得执行 |
| DB-P1-02 缓存/撤销保留 | 无统一TTL/授权撤销清除策略；CASCADE可能删历史，RESTRICT也可能阻删 | 确定下架/撤权/缓存v2失效/Storage与历史保留准则、dry-run和批准流程 | 否 / 对应数据处理公开前需完成 |
| DB-P1-03 Sync/镜像与并发 | 审计dry-run也写，批次与Offer/history不构成单个DB事务；job lease和去重仅局部 | 动态写入另批，失败/重试/部分成功/并发/重复快照、生产规模查询及锁预算验证 | 否 / 开放writer时阻塞 |
| DB-P1-04 索引/类型/SQL NULL | 本地索引存在不证明计划；approved图CHECK涉及nullable confidence，CHECK UNKNOWN不拒绝NULL，trigger非全面证据校验 | 核实实际定义和应用保证、隔离反例；仅按测量决定索引/约束变更，不能靠TS推定DB数据 | 否 / 发布风险评估及相应路径验收 |
| DB-P2-01 多品类载体 | phone限制仍在，K1-C草案未部署，纯回填无writer | 第二品类独立审批后按既有加法设计推进，不为手机首版盲目解除约束 | 否 / 不阻限定手机切片，但禁止新品类上线 |

“生产风险”不等于已确认生产发生漏洞：本轮没有连库。上述静态发现需核验/任务审批，而非现在修改SQL；真实生产MVP保持NOT READY。

## 6. 后续远程只读证据清单（本轮未授权/未执行）

### 四项P0重点复核：触发条件与最小修复设计边界

下表只描述本地定义可能触发的行为；**四项生产状态均UNKNOWN**，不是已确认的生产漏洞或数据受损。设计讨论不构成实施许可，不修改历史Migration。

| 风险/本地证据 | 触发条件与潜在影响 | 后续只读材料 | 最小修复设计的兼容要求 | 独立审批 |
| --- | --- | --- | --- | --- |
| 匿名缓存插入：M02的GRANT SELECT, INSERT及cache insert WITH CHECK(true)；insight-cache-repository.ts使用publishable客户端 | 若部署实际保留相同ACL/RLS且公开API可达，非受信任来源也可能插入符合结构的缓存行；应用facts/hash和结构解析不认证写入者 | 实际表/Schema/default ACL、policy、角色与API暴露状态，旧缓存来源审计的脱敏汇总；不读取原始建议或用户内容 | 若改可信服务写入，应同时保留合法缓存读取、三键去重、v2语义及fallback；不能只撤权导致现有publishable upsert失败后伪称修好，也不批量清缓存 | ACL/RLS/DDL及必要客户端改动分别批准；旧数据审计/清理DML另批 |
| History/cache独立FK：M03/M02各自product_id、variant_id引用父表，无复合归属FK；M06已有Variant复合UNIQUE | 当受信任或获准写入路径提交两个分别存在但不相属的ID时，现有独立FK不阻止错绑；可能使历史/缓存身份不一致 | 两表归属冲突聚合计数、实际FK/unique及writer清单；不导出业务行 | 先审计旧错绑，不猜测归属；如增加复合FK应复用(product_id,id)键，评估现有CASCADE、旧reader/writer、验证锁预算和分步约束验证 | 新forward DDL独立审批；任何存量归属修复DML另批并备份 |
| source覆盖：M13首个UPDATE无WHERE，对source逐行lower/btrim，未识别字符串写unknown | 执行该历史迁移时若有非白名单字符串或大小写/空白差异，原表示可能丢失；迁移后不能由unknown还原 | 已执行版本/SQL内容、执行前来源分布/脱敏审计或备份是否存在、当前来源聚合；缺历史材料明确不可恢复证据不足 | 不重跑M13、不从平台名推断来源；未来归一前先审计/保留可追溯原值，评估旧代码白名单/默认值兼容；来源修复只按确定性证据 | 新迁移/DDL、任何来源UPDATE的DML单独批准；恢复原值须有可靠材料 |
| Seed指纹非exact ID：M13第二UPDATE以catalog、#、seller/title/platform/id后缀和legacy identity组合筛选 | 若未来真实Catalog行恰好满足组合，执行/复用该回填可能误标seed；历史24行成功不证明未来不会碰撞 | 当前指纹命中数量/身份碰撞聚合、已知Seed fixture对照、原执行范围材料；不直接导出真实商品记录 | 后续若确需类似backfill，使用已知确定性Product/Variant/Offer exact allowlist并保留多条件，无法确认保持原来源；不改既有ID/价格，不广泛catalog→seed | 新版本及回填DML须独立批准；现有误标修复需原始来源证据，不能猜测 |

以上缺口在只读核验、兼容验证和独立处置前不关闭。完整13份重放、有效恢复点和权限治理结论仍是发布前置，不影响诚实的本地隔离演示。

每项均须独立批准目标项目、读取范围、操作者和输出位置；尽量只取元数据/聚合，避免业务行和秘密。**批准只读不包含DDL、migration、repair、回填或业务写入**。

| 项目/原因 | 本地依据 | 需要的远程只读结果 | 敏感性/差异处理 |
| --- | --- | --- | --- |
| 项目归属/环境/版本 | config本地项目名不是云归属 | 项目环境标识、角色权限、PG/扩展/部署SHA与负责人确认 | 项目标识可敏感，脱敏保存；目标不明停止 |
| migration history/schema版本 | M01–M13及K1-C草案 | 版本/名称/登记记录、实际列类型/默认/NULL、CHECK、FK/unique、函数/trigger定义 | SQL定义可能含内部信息，审查脱敏；差异先分类，不做repair或重跑 |
| RLS/Grants/default privileges | 本地公开read及AI insert、服务角色收窄 | pg_policies、RLS/force标志、角色BYPASSRLS、表/函数/schema/default ACL摘要 | 不导出角色密码/凭据；发现不一致先受控风险报告、另批修复 |
| 索引/关键查询 | Catalog三表加载、history Variant时间、cache三键、jobs claim | 必需索引/有效性、约束状态、经批准的无数据查询计划与聚合规模 | 统计可能敏感，禁原始行；无自动EXPLAIN ANALYZE或业务扫描授权 |
| Product/Variant/Offer与缓存归属 | 现有FK/gate与独立FK风险 | 错绑计数、重复identity、非法金额/来源、NULL分布、seed指纹碰撞等聚合 | 业务聚合仍需授权；异常不猜测修复来源，不导出商品原始记录 |
| Storage | M10公共bucket和本地无object写policy | bucket公开性/限制、对象policy/ACL、元数据引用与缺失计数，实际权限角色 | URL/路径可能敏感，脱敏；不list/download文件本体、不上传/删除；对象访问另批 |
| 备份/PITR/恢复能力 | 仅核心本地历史记录 | 托管备份配置/最近成功状态、保留范围、恢复点、脱敏恢复演练与RPO/RTO | 备份本体和真实数据不可取；恢复演练不是只读，另批独立环境 |
| 自动部署与写入者 | 代码/runner/worker入口 | CI/托管任务是否自动DDL、service身份清单、允许writer/回退配置的存在性 | 只证明配置，不输出key；若有自动迁移风险暂停发布另审 |

## 7. 正式变更前的审批和恢复要求

1. 先固定目标SHA、环境、SQL版本与对象差异，由数据/发布责任人审批只读范围；本轮只提供清单，不生成可直接批量执行的SQL脚本。
2. 备份覆盖public数据、必要auth/roles、Storage元数据与文件本体以及配置边界；托管数据库备份不自动证明文件本体/全部配置已备份。确认可用恢复点、权限、保留期及RPO/RTO，并在独立批准环境恢复验证。没有记录即未验证。
3. 每份拟执行forward migration先完成完整本地兼容/失败/重复保护/锁与容量验证；M13等数据覆盖须有preflight分布及可追溯原值恢复材料。旧历史SQL不得修改后重放。CI/Vercel代码部署不应被假设自动执行或绝不执行DDL，需实际配置证据。
4. 审批必须分别列出DDL、数据回填/DML、RPC/writer、Storage、角色/权限变更与维护窗口；只读审批不能复用为这些操作许可。按最小权限和双人复核原则确认实际操作者/目标。
5. 变更前后保存schema/ACL/索引/trigger快照、聚合行数/身份/价格/source/hash校验，记录执行事务、锁超时和日志。失败停止后续、先判事务是否完整回滚；部分完成不得盲目重试。
6. DDL提交后优先停止新writer并回退兼容代码，保留加法字段；必要时经批准forward修复或从验证过的恢复点恢复。来源原值已覆盖、CASCADE数据删除、Storage文件删除不可凭反向DDL复原。审批恢复造成的数据丢失窗口并防重复消费。
7. 新旧应用同时运行、字段nullable和缓存版本需各自验证；不得把未部署K1-C字段当已存在，不启用第二品类。完成后给实际生产验收结论，本地静态报告不能代替。

## 本轮交付边界

完成本地证据盘点，不表示全栈迁移执行、生产权限合规或恢复可用。最终审查仅文档一致性/引用、diff与敏感检查，不重跑tests/Build；没有业务代码/schema变更，按独立授权进行文档Git收尾，不启动5-D。下一步先由用户审查风险和远程只读证据范围，再决定是否授权独立核验；重大权限或数据变更另立最小任务。
