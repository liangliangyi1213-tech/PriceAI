# 2K-5-C1 四项P0治理设计及只读审批包

基线adc3d2a02ce5e59eda80a87f736f6aafffce53e6；本轮仅本地阅读和文档设计，无SQL/迁移执行、远程连接、凭据或业务操作。生产四项实际状态全部**UNKNOWN**，P0未关闭，真实MVP仍NOT READY。本文件不在supabase/migrations中，不构成DDL/DML或读取授权，不启动5-D。

证据与13份正式迁移顺序沿用[本地治理盘点](database-governance-audit.md)；已有五核心历史执行不等于完整Supabase栈重放。以下是供审查的前向设计，不修改已应用历史SQL，不将“设计完成”写成“风险已修复”。

## 1. 缓存：可信写入与旧缓存隔离

**本地证据**：20260904000000_create_product_insights_cache.sql（M02）启用RLS，未写FORCE RLS；GRANT SELECT/INSERT TO anon,authenticated；INSERT policy WITH CHECK(true)。生效需要实际Grants、schema/API可达、角色及RLS等共同条件，生产未核验，不能凭policy一句话断言生产匿名可写。service_role/owner是否BYPASSRLS及实际ACL也未验证。

src/lib/ai/insight-cache-repository.ts读和ignoreDuplicates upsert均用getSupabase()；src/lib/supabase/client.ts是publishable身份、无持久用户session。业务上写缓存的是服务端getProductInsight，不是需要浏览器写入的功能，但当前服务端仍依赖该公开角色权限。product-insight.ts先buildProductFacts/admission，再以Product/Variant/hash查询并parseProductInsight；结构解析和当前事实gate不认证历史JSON写入者，也不证明建议内容真实。AI v2 hash不是秘密或授权token。

**推荐最小方案**：后续独立实现缓存专用server-only写客户端；缺配置拒绝写、保持安全fallback；在数据库前向版本中撤销anon/authenticated缓存DML及删除宽松INSERT policy，复查PUBLIC、继承角色、default ACL、额外policy，保留已批准的SELECT范围。仅授所需可信服务身份SELECT/INSERT，ignoreDuplicates保持原语义，不因方法名upsert额外授UPDATE/DELETE。不要修改所有其他表的service权限。

取舍：复用现有服务端service_role最少部署复杂度，但它是高权限可信身份，缓存客户端边界不是数据库强隔离；专用最小权限角色更好隔离但需独立凭据/连接运维、role及RLS策略设计。公开可执行SECURITY DEFINER RPC不是自动安全替代；authenticated按用户写需要全新所有权模型，不适合为此重构共享商品缓存。FORCE RLS也不能替代收敛grants/policy或约束BYPASSRLS身份。

**旧记录**：不能从created_at、model、hash或可解析结构推断可信。先取脱敏来源审计摘要；没有写入证据的旧记录为unverified。推荐加仅可信writer可建立的准入标记/服务端读取条件（初始默认unverified，不能默认全部trusted），新writer在权限收紧后的事务中写trusted；现有v2事实hash不变，新增信任条件与业务语义hash分离。只信任可核实记录，新写入同三键遇unverified冲突时不可沿用ignoreDuplicates而永久留住旧行：需另批按证据迁至受限隔离表后重建，或经过审查采用新的可信存储命名空间。不得临时全表授UPDATE、清空缓存或将旧JSON重新标trusted。

**上线兼容**：权限与新writer/reader需协调窗口，旧版本publishable写入会被拒绝，新reader忽略unverified并安全降级；旧reader仍可能读未验证行，窗口内必须停止其交付或完成版本切换并验证，不能假设已有全局开关。若无法确保版本切换，保持生产NO-GO。隔离旧缓存可能造成命中下降/模型请求增加，需先有授权和预算，fallback优先，不自动补发真实模型请求。

需要前向ACL/policy及最小信任元数据版本、必要可信客户端/读取兼容的独立代码任务；本轮不实施。旧缓存隔离/回填DML另批。备份表内容/ACL及原policy定义，回退以可信读降级为先，不以重新开放匿名写为默认恢复。验收：anon/auth写拒绝、合法服务写成功、未授权RPC拒绝、旧unverified不交付、三键/当前Variant/v2缓存合法行为和fallback不回归。

## 2. History与缓存：复合归属约束

**本地证据**：M02 product_insights和M03 price_history各有product_id→products、variant_id→product_variants的独立CASCADE FK；不保证二者属于同一商品。M06 20260912000000_create_product_images.sql已建立product_variants UNIQUE(product_id,id)，但生产是否存在且有效UNKNOWN。History读按variant_id，cache按三键，应用writer检查不替代DB归属。

**推荐**：两个子表分别增加(product_id,variant_id)→product_variants(product_id,id)复合FK，保留当前ON DELETE CASCADE语义；原独立FK先保留，是否清理冗余另评估。先远程只读核对父UNIQUE、子索引和错绑计数，无错绑材料前不猜测修复。需要的只读查询设计：子表LEFT JOIN Variant ON variant_id=id，聚合统计“Variant缺失”“父Product缺失”“Variant.product_id与子product_id不等”数量；输出计数，不输出IDs/行内容。

索引先复核实际前缀：cache三键unique已有(product_id,variant_id)前缀，一般不另建同前缀索引；history目前以variant_id/时间索引为主，是否补(product_id,variant_id)由目标删除/约束查找成本及实际规模判断，不宣称必需或已具备。父UNIQUE若缺失/不兼容先停止，另批恢复前置，不用应用“唯一”证明DB索引有效。

可分阶段：独立前向版本ADD FK NOT VALID以避免在该步骤扫描全部旧行，但仍需短时锁，且新增/更新行立即受约束；旧坏行不会因此消失。先审计并另批隔离/修正，再单独VALIDATE CONSTRAINT扫描存量。新增约束、验证和并发写有锁/资源成本，NOT VALID不是零锁/已验证；批准lock/statement timeout与维护窗口。若需CREATE INDEX CONCURRENTLY，应单独非事务步骤，验证失败/invalid index恢复，不能塞入同一事务并声称原子回滚。

旧合法writer不受逻辑影响；依赖错绑的旧数据/客户端会失败，应视为需审计而非放宽FK。CASCADE交互、并发更新、旧读路径、NOT NULL现状和新增约束错误处理均需验证。可选trigger更复杂且易被受信任路径绕过，已具父复合键时优先FK。约束本身不授SKU/价格/AI资格，也不补全Offer proof。

需要新的前向约束/必要索引版本及验证步骤，修复DML另批。先备份错绑聚合和受限恢复材料，不删历史/AI记录“凑零”。验收：错绑新写拒绝、合法新写允许、旧冲突导致验证失败而非静默丢失、修正后VALIDATE成功、CASCADE与唯一性及当前History/AI/Score读取保持一致。

## 3. Source：保留原始证据而不改历史

**本地证据**：M13 20261206122826_make_offer_facts_nullable_and_add_history_provenance.sql第一个UPDATE无WHERE，对source作lower/btrim；七个已知值规范化，其他全部unknown，后接seed回填。现有canonical分类不能保存原始表示。既往已执行原值是否存在于备份/日志UNKNOWN；现有unknown不证明原来为空、某个供应商或已核验。

**推荐非破坏性方案**：保留现有canonical source及其白名单/默认unknown，新增仅受限服务可访问的来源审计载体，记录对象身份、原始表示（经单独内容/安全审查）、采集阶段/时间、输入是否原始、规范化规则版本、结果和证据来源。不要把source_raw直接放公开SELECT的offers或history，避免字符串包含敏感信息时通过公开API泄漏；不记录平台raw response、Token或整条请求。审计载体私有schema/RLS/ACL、保留/删除和导出策略需独立设计，不能仅依赖前端隐藏。

七个已知canonical值及可确定的大小写/空白映射可以维持兼容，但新输入在任何归一前先保留必要证据；未登记的历史别名或供应商字符串不自动提升recorded/verified，只做unknown加受限待审记录。旧兼容seed只按确定性识别方案处理。对当前快照捕获必须注明“迁移后observed”，不能把当前unknown伪造为迁移前原值；如无执行前材料，原字符串丢失状态为unrecoverable/UNKNOWN，禁止由商品名、平台或价格反推。

不可逆覆盖检测仅靠新库不充分：将已登记迁移版本、受限执行前来源分布/原值材料与当前规范化结果比较，标记大小写/别名丢失数量和缺证范围。审批包只输出canonical七类、NULL/blank/other计数及unknown总量；未知原字符串不输出，防其含秘密/业务标识。无旧备份时不能给“没有信息损失”的PASS。

可选public新列虽更少对象，但扩大公开字段风险；私有审计推荐，增加一个对象不应扩为通用事件平台。需要新增前向审计schema/table/ACL及将来writer捕获设计，默认不改现有source；新列/审计逻辑不得改变旧reader、price/ID或v2 hash事实语义。将来若经证据修改canonical来源，须遵守现有hash语义触发相应失效，不借此批量清缓存。

备份source与identity/版本，严格限制原值恢复材料访问。现有M13不可修改/重跑；无数据更改时回退只停新writer保留审计，不删除证据。验收：原输入可追踪、公开角色不可读审计、unknown不升级、旧canonical/NULL/readiness行为兼容；确需恢复source的DML在证据充分且独立批准后另做。

## 4. Seed：冻结精确范围、联合校验、只更新确定行

**证据**：M13的Offer回填只含catalog、url=#、平台/seller/title、id=variant后缀及legacy identity，未限制24个exact ID。当前supabase/seed.sql由表SELECT生成Variant/Offer，也可能扩及库中其他Product/256GB Variant；**不应把该SELECT本身作为未来精确白名单**，也不把它用于生产重置。

建议将已知空库Seed的24个Offer冻结为显式tuple集合(product_id,variant_id,offer_id,offer_identity,platform,seller,title,url)，不在执行时扫描全库动态扩展。证据为[supabase/seed.sql](../../supabase/seed.sql)中的8个显式Product ID、固定Variant后缀与三组Offer后缀/字段规则，以及[M13原回填条件](../../supabase/migrations/20261206122826_make_offer_facts_nullable_and_add_history_provenance.sql)。下面24个ID逐项由这些本地规则推导，不代表生产这些行已获核实，也不代表取得任何真实平台数据用途授权：

| Product（Variant固定为Product ID + -256GB-黑色） | exact京东Offer ID | exact淘宝Offer ID | exact拼多多Offer ID |
| --- | --- | --- | --- |
| apple-iphone-16-pro | apple-iphone-16-pro-256GB-黑色-jd | apple-iphone-16-pro-256GB-黑色-tb | apple-iphone-16-pro-256GB-黑色-pdd |
| apple-iphone-16 | apple-iphone-16-256GB-黑色-jd | apple-iphone-16-256GB-黑色-tb | apple-iphone-16-256GB-黑色-pdd |
| huawei-mate-70-pro | huawei-mate-70-pro-256GB-黑色-jd | huawei-mate-70-pro-256GB-黑色-tb | huawei-mate-70-pro-256GB-黑色-pdd |
| huawei-pura-70 | huawei-pura-70-256GB-黑色-jd | huawei-pura-70-256GB-黑色-tb | huawei-pura-70-256GB-黑色-pdd |
| xiaomi-15 | xiaomi-15-256GB-黑色-jd | xiaomi-15-256GB-黑色-tb | xiaomi-15-256GB-黑色-pdd |
| xiaomi-redmi-k80 | xiaomi-redmi-k80-256GB-黑色-jd | xiaomi-redmi-k80-256GB-黑色-tb | xiaomi-redmi-k80-256GB-黑色-pdd |
| oppo-find-x8 | oppo-find-x8-256GB-黑色-jd | oppo-find-x8-256GB-黑色-tb | oppo-find-x8-256GB-黑色-pdd |
| vivo-x200 | vivo-x200-256GB-黑色-jd | vivo-x200-256GB-黑色-tb | vivo-x200-256GB-黑色-pdd |

tuple还须同时校验：Variant实际FK归属上述Product，storage=256GB/color=黑色/region=国行/condition=全新；offer_identity=legacy:加exact Offer ID，url=#；jd对应京东/品牌旗舰店/官方正品，tb对应淘宝/官方旗舰店/官方正品，pdd对应拼多多/百亿补贴/正品补贴。只允许待批准的原source=catalog→seed；已seed且同指纹视为no-op，mock/platform_sync/verified_platform/live_platform/unknown或任何不符均跳过并计数，不用价格或模糊标题补齐。

即使exact tuple也不是绝对真实性证明；若已知ID可能被重用、原身份被人为覆盖或历史材料冲突，必须停下不猜测。远程预检仅输出expected=24、exact present/eligible/already-seed/missing/conflict/skipped计数，不导出真实商品行。缺失或冲突不能为了得到24而生成或改数据；正常候选更新上限24，实际允许少于24或零。

将来backfill应在单次批准事务锁定exact候选、比对期望旧值，留before/after审计摘要与受限恢复快照；条件变化、超限或冲突则整体停止，其他不匹配正常跳过。重复执行只会对仍catalog且符合tuple的集合操作，不能扩大范围；同一migration按版本机制防重。M13已执行后如果有未在allowlist内但标seed的记录，不能直接反向改catalog，需原source证据及独立DML审批。

需要新的forward版本/受控backfill设计，而非改M13；必要私有审计依赖上一项先完成。代码Legacy Seed兼容规则本轮不动；后续如收窄代码也应独立任务及金样回归，避免DB修复被旧宽指纹重新解释。保留历史15条history exact tuple规则，不按Offer名单联动覆盖所有history。回退依赖批准的before快照和并发写保护，不统一seed→catalog。

## 5. 最小远程只读核验审批包（待用户批准，不执行）

审批人填写：目标环境/项目别名、归属责任人、目标应用SHA、读取操作者/最小角色、SQL最终文本审查编号、执行窗口、statement/lock timeout、输出位置和保留期限、PASS/FAIL/UNKNOWN裁决人。不得在此填写连接串、密码、Service Role Key。批准元数据不等于批准业务聚合，批准SELECT也不含导出/备份恢复/DDL/DML。

| 包/目的 | 最少元数据或聚合/是否读业务 | 最小角色和成本/锁边界 | 脱敏与判定 |
| --- | --- | --- | --- |
| R0 目标/schema/history/恢复前提 | 项目归属、环境、PG版本、13 migration登记及相关定义；托管备份/PITR配置和最近成功状态，非备份内容 | 经批准的元数据只读/控制台只读操作者；不得以service key登录。不能越权读取系统用户/密码；平台限制时由管理员提供脱敏导出。短事务、上限超时 | 项目别名、不输出账户标识；版本/定义一致才PASS；drift为FAIL待处置，缺权限/材料为UNKNOWN；备份配置不证明已恢复成功 |
| R1 P0-1 cache权限 | schema/table/default ACL、继承角色、BYPASSRLS/owner属性、RLS/force flags、全部policy及缓存读写部署身份；只读聚合行数/可信来源可用性，不看insight文本 | 元数据只读角色；业务计数另授权SELECT列范围；禁止试插/试删来“验证”拒绝。系统目录查询通常小，定义/角色范围仍需限制 | 仅必要权限摘要和计数；公开写通路有适用ACL+policy等证据则FAIL；可信写入且客户端兼容有证据才PASS；不能判定有效权限则UNKNOWN |
| R2 P0-2 复合归属 | 父UNIQUE/索引有效性、两子表FK/索引，LEFT JOIN归属冲突与孤儿计数；涉及业务ID内部比较，不返回值 | 授予仅相关ID列SELECT的只读角色或管理员提供聚合；可能全表join扫描/AccessShare锁与IO，预估规模、设超时，不自动EXPLAIN ANALYZE，不长事务 | 只给总数/冲突数；无复合FK记录为控制缺口，不能因零冲突宣称约束已生效。约束实际验证且零错绑才对应PASS；异常FAIL，成本/权限不足UNKNOWN |
| R3 P0-3 原值保护 | 当前canonical分类/NULL/blank/other计数、可用执行前来源审计的存在性/覆盖范围；不返回unknown原字符串 | 仅source列聚合授权；可能扫描offers，设预算/超时，不读取备份业务内容或运行恢复 | 小样本稀有类别归other、不返回词值/散列；原始证据可追踪且保护设计证实才PASS；确定覆盖丢失FAIL，无法证明原值UNKNOWN |
| R4 P0-4 Seed范围 | 冻结24tuple存在/归属/字段匹配/已seed/eligible/跳过/冲突计数；本地fingerprint宽命中与exact集合外命中数量 | 最小相关字段SELECT只读或由管理员提供聚合；索引ID查找24条，宽指纹对比可能扫描，另列预算；不锁行FOR UPDATE | 只输出计数及规则版本；exact且无冲突才可通过候选核验，不能视为执行批准。多余/冲突FAIL，材料不足UNKNOWN |

R0–R4均尚未获得执行授权。只有用户明确批准目标项目、具体查询文本与范围后，才能在单独任务中执行；本文件完成或Git归档均不构成连接许可，也不包含Storage操作许可。

生产风险状态在收到批准并真正核验前一律UNKNOWN。只读目标是发现事实，不把期望值硬编码成结果；权限隐藏导致“查不到policy”不等于没有policy。若需要原值恢复或旧缓存处置，应另发受限数据审查与DML审批，不把本审批包扩成数据下载许可。

## 6. 未来隔离验证计划（本轮未运行）

使用独立非生产空白Supabase测试栈和合成数据，不用生产快照；13份正式迁移按现有文件名顺序重放，包含auth/roles/storage依赖，而非裸PG假装全栈。固定镜像/runner版本，记录RLS/ACL/约束与migration history；新治理版本放在后续独立批准任务，不能在本轮创建自动部署文件。

1. RED复现四类本地风险：非可信角色插入、跨Product组合、未知来源被规范化覆盖、白名单外宽指纹命中；由隔离角色会话及合成行证明，不用真实匿名平台试写。
2. 缓存GREEN：anon/auth INSERT/UPDATE/DELETE拒绝、批准service写合法行成功；公开read按批准范围；PUBLIC/继承角色/RPC不可旁路。旧客户端拒写时安全fallback，新reader拒unverified，合法v2命中不变；同键旧记录不被ignoreDuplicates永久占住。
3. 身份GREEN：父复合键/子索引现状匹配，NOT VALID拒绝新坏行，旧坏行使VALIDATE失败；仅确定性修复后验证成功；合法旧客户端和CASCADE行为不回归。测试并发、超时和失效索引恢复，不用应用异常替代数据库约束证明。
4. Source GREEN：已知、未知、空白/大小写、历史别名及疑似敏感串的受限保留/拒绝输出；不变canonical、不升级unknown；post-migration observed不冒充原始证据，历史原值缺失保持UNKNOWN。未授权角色不能读审计载体。
5. Seed GREEN：24exact正常、已seed、missing、每个tuple字段冲突、白名单外相似ID/卖家/title、platform_sync/verified/live及并发改值；匹配才更新、不符跳过，重复运行范围不扩大；不改金额/身份/15history值。
6. 恢复和兼容：前后行数、ID、金额、来源、事实hash、权限精确对照；中途失败验证事务/独立步骤实际边界；保留旧权限定义及受限before快照。锁竞争/表扫描与query timeout、旧/新代码并存、无真实API/AI/Storage写均记录。

验收报告必须给实际PASS/FAIL/BLOCKED/NOT RUN、版本/命令/角色、计数和耗时；不可把静态SQL/TS通过当数据库执行通过。只恢复应用代码而未恢复正确数据库权限不算恢复；不得为回退重新开放不可信缓存写入。

## 7. 版本顺序、审批与待决选择

推荐独立forward工作单元：F1可信缓存ACL+信任元数据和配套reader/writer切换；F2复合FK/必要索引，再单独存量处置与VALIDATE；F3受限来源审计载体，后续writer捕获；F4冻结Seed名单及必要受控回填。实际是否执行、版本号、SQL和顺序由只读现状决定，不假定四项必须都有生产UPDATE。既有M13不可重跑；已正确seed的24行无需制造新回填。

**实施前须决策但不需重构架构**：缓存service role复用还是专用身份；旧缓存隔离表/信任标记与部署窗口；来源审计保留位置、访问与保留期限。FK优先方案已有父复合键本地依据，生产若缺失须先另审。不存在必须先重写价格/Score/AI/Matcher/Sync才能完成设计的架构分歧。

任何DDL/ACL/RPC、数据修复/隔离DML、恢复演练与实际生产执行分别批准；先有验证过的备份恢复点、RPO/RTO、窗口和回退责任人。数据库备份不自动覆盖Storage文件/项目配置；本轮未取得生产恢复证据。若需真实业务快照，脱敏及授权独立完成，不能在隔离测试任务中默认获取。

当前仅可申请下一步**R0–R4限定元数据/聚合的远程只读核验授权**，以及另行批准的**非生产合成全栈验证授权**。二者都尚未批准或执行；不请求笼统service-role访问，不自动进入5-D。设计和文档归档不关闭P0、不放行真实MVP。
