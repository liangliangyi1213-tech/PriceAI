# 能力与证据总表

## 2K-5-C2-Q 查询文本审查准备

- [R0–R4逐条审查包](database-readonly-query-review.md)已形成待审SQL与人工控制台证据清单；按编号列明对象、最小权限、返回范围、预算及判定，元数据/业务聚合/人工备份配置证据分开审批。
- 已完成17段SQL最终人工静态审查与文本检查，未使用数据库解析器或执行SQL；Policy查询只判存在性，业务聚合前仍须审查适用RLS及函数依赖的副作用。13迁移版本、两处24个精确ID与引用已核对；目标项目/生产属性、通道/可见性、最终查询文本与预算/输出位置均需明确批准。实际远程核验BLOCKED，四P0继续UNKNOWN，生产MVP NOT READY；文档归档不授权DDL/DML/Storage/恢复或后续阶段。

## 2K-5-C1 四项P0最小设计与核验准备

- 已形成[治理设计与审批包](database-p0-governance-design.md)：缓存可信写/旧记录隔离、History/cache复合归属、私有来源证据保留、冻结24个exact Seed ID及联合校验。只读审批R0–R4含最小数据、角色、查询成本/脱敏及PASS/FAIL/UNKNOWN标准。
- 当前publishable缓存writer依赖旧INSERT，不可只撤权不兼容切换；旧JSON的v2 hash/格式不证明可信。复合FK需核实父UNIQUE/存量；source旧值缺证不反推；Seed不对相似行或unknown猜测更新。拟用forward版本/代码配套另批，现有13迁移未改。
- 已完成本地阅读、文档设计及最终文档审查，生产四项仍UNKNOWN，治理P0未关闭，MVP仍NOT READY。完整Supabase合成重放/角色拒绝/失败恢复仅计划未运行；无远程连接、SQL执行、密钥、API或生产操作。R0–R4尚未获执行授权；文档归档不批准核验，不启动5-D。

## 2K-5-C 本地数据库治理静态盘点

- 本轮完成[数据库治理盘点](database-governance-audit.md)：13份正式migration、9张public表、Storage基础、RPC/trigger、手写Row类型及实际读写入口；K1-C属性载体仍为目录外草案，五核心历史隔离验证不等于13份Supabase全栈重放。
- 本地高优先级风险：AI缓存anon/auth INSERT WITH CHECK(true)、history/cache独立FK无Product/Variant复合归属、source迁移覆盖未知原值且Offer seed指纹非exact allowlist、生产ACL/schema/history/备份未知。仅静态发现，未认定生产已发生漏洞，不执行整改。
- 应用K2-B/K2-C/Sync gate与DB CHECK明确区分；公开Storage对象不等于表RLS；service角色为受信任路径。远程元数据/聚合核验、恢复演练、DDL/DML/Storage/角色变更分别需独立批准，生产MVP仍NOT READY。
- 本轮开工GitHub实际main=8a4a323，与本地一致。仅三份文档，最终复核四项P0触发/影响、生产UNKNOWN、只读材料、兼容设计和独立DDL/DML审批；按独立授权完成文档Git收尾，未连库、未读取环境秘密、未执行SQL/迁移/Storage，不重跑tests/Build，不启动5-D。下方旧阶段“5-C未启动”为历史快照，不代表本轮本地盘点未开展，也不构成远程操作授权。

## 2K-5-B 平台权限只读证据盘点

- 已完成本轮盘点，见[平台权限证据矩阵](platform-permission-evidence.md)。2026-12-23公开网页尝试：PDD六入口和淘宝入口不可读，JD联盟无正文、零售仅JS提示；无可适用于PriceAI的已核实用途授权正文。45条用途记录均UNKNOWN，不从审核/历史成功/文档存在推定许可；JD项目受限禁用边界保留。
- PDD审核/工单/邮件为用户提供沟通事实，原件/主体/日期待补；普通文档指引不是跨平台、AI或缓存许可。PDD/TB代码仍product_only，无完整真实SKU证据，JD仍stub。官方URL、逐项缺口、P0/P1/P2及未发送咨询问题已登记。
- 最新U-P2：按用户提供的多多进宝官方客服邮件转录，当前描述场景属于普通多多客、不涉及工具商权限；身份分类单独登记，邮件日期/完整头信息未知，原件由用户私存。客服保留按实际推广行为判断，不明确批准跨平台、AI/第三方模型、缓存/图片/更新或SKU用途；45项具体权限继续UNKNOWN。
- 权利和K2-B/K2-C/Sync gate独立；生产MVP继续NOT READY，既有本地演示限定结论不变。最终审查仅三份文档并按独立授权Git收尾，无业务API、凭据、生产DB/Storage/缓存或发送邮件/工单，不启动5-C/D。

## 2K-5-A 首版切片与证据规划

- 已完成文档层范围冻结，详见[MVP发布切片](mvp-release-slice.md)：手机商品级参考＋已收录规格对比＋事实及许可满足时的AI辅助；长期全品类架构不变。仅已有隔离本地演示GO，公开演示部署和真实生产MVP均NO-GO。
- G01–G12分级记录当前证据、缺口、角色/阶段、完成条件及两种形态阻塞；PDD咨询收到为用户提供事实，跨平台展示/AI/缓存许可未确认，不由文档或历史API成功推定权限。JD排除，PDD/TB product_only不晋升正式SKU。
- 只新增规划，不修改运行代码/策略/schema，不调用真实依赖、不部署/迁移。5-B授权与5-C治理可并行准备；5-D受对应许可及单次预算批准约束，5-E对实际候选补验，5-F独立决策；均未启动。历史测试/Build未在本轮重跑，文档规划完成不等于发布门槛通过。

## K4-E5-F 综合收尾结论（当前状态入口）

- 综合报告及逐功能分层矩阵见[消费者综合验收](../testing/k4-e5-f-acceptance.md)。A/B/C/D稳定JSON、8/12/7/2张PNG及C修复前FAIL均实际核实可用；A未记录浏览器版本，不补猜。当前代码包含四阶段脚本与修复，70次成功执行包含重复场景，不称70个独立功能。
- 2K-4手机消费者代码及限定离线Edge范围可收尾（PASS WITH LIMITATIONS）；真实生产MVP NOT READY。E5-E无未解决已发现缺陷，无需制造开发。C原报价展开BLOCKED由D合成PDD场景局部补验，淘宝独立展开仍NOT RUN；下方旧阶段待办是当时快照，以本综合矩阵判断当前覆盖。
- 历史自动化最终1361通过/1跳过；C/D隔离实体副本标准Build实际成功。本轮仅文档与证据检查，不记重跑tests/Build。生产、真实授权/AI/缓存、完整13迁移重放、真机/其他浏览器仍待独立验证。
- 编写报告时远程查询失败后，同步既有E5-D提交收到GitHub Everything up-to-date；最终审查按独立授权提交三份文档，不改产品代码。2K-5只建议先冻结发布切片与证据清单、补P0授权/数据库治理及后续受控验收，不自动启动。

## K4-E5-D 消费者边界浏览器验收

- 显式--boundaries复用E5-A隔离环境，默认fixture不变；最小增加三款已有Mock和六条合成PDD形状product_only参考卡，仍无Variant/SKU确权、无持久化Offer，图片/链接为空。生产及单独边界开关不能启用，新增两项隔离测试。
- Edge 1280×720/390×844真实24 PASS/0 FAIL：参考卡展开/收起及条件提示、参考100元不替代正式6500元及73分；上限4/第五件拒绝/移除再添加；超限重复URL、跨商品/缺失/空/重复Variant、无效viewVariant、404 Product、孤立参数清理、异常历史恢复与无报价降级。未发现需放宽或修改业务安全策略的问题。
- 归档priceai-k4-e5-d/run-fIK4rq（完整本地路径见docs/testing/consumer-preview.md），外部页面请求阻断0、脚本异常0；全量1361通过/1跳过，lint/typecheck/语法通过；标准Turbopack在无凭据网络隔离实体副本成功。无真实API/生产操作，GitHub只读查询仍失败，不能用本地跟踪一致宣称远程同步。
- 仅关闭上述代表性浏览器场景。淘宝独立展开、真实AI/缓存/Sync动态生产验收NOT RUN，全部URL/四商品规格排列和真机未覆盖；E5-E/E5-F保留实际待办。最终收尾复核七文件、隔离边界及已有证据，无运行逻辑修复，按独立授权提交，不自行启动后续阶段。

## K4-E5-C 移动消费者核心操作验收

- 最终审查无阻塞，仅确认已测Edge版本：autoComplete历史恢复的跨浏览器及真机行为未验证，不将18项移动模拟PASS扩大为全浏览器/MVP验收。原GET提交、URL/身份和数据资格不变，报价展开BLOCKED保留。

- 复用E5-A离线环境和原fixture，新增scripts/consumer-mobile.cjs；Edge 159.0.4402.72、390×844、isMobile/hasTouch=true、DPR1、Windows默认UA，未冒充真机。
- 真实18 PASS/1 BLOCKED：首页搜索、筛选开合/应用、排序、非首规格详情/切换、当前规格加入Compare、返回搜索添加第二件、显式与自动规格隔离、Compare规格更新、触控横向滚动和固定列、来源说明、Tab焦点、刷新/前进后退、删除/重新加入与无报价安全降级。报价展开因fixture没有额外报价控件BLOCKED。
- 发现并最小修复Compare历史导航控件残留值：URL/表格256GB黑色但下拉框512GB白色；原GET表单仅加autoComplete=off及注释，禁止恢复旧未提交控件值。没有改价格、Score/AI、身份、来源、平台或Sync策略。修复后原桌面20项回归通过。
- 24次触控目标实测86–340px宽/44px高，中心及左右命中检查通过；最终表格356px视窗/704px内容，触控事件使scrollLeft从0到249，固定首列x=17不变，无页面级横向溢出。搜索与Compare选择/更新/移除均有可见Tab焦点，来源说明14px/20px；不等于真机舒适性及完整无障碍验收。
- 最终JSON/截图(run-cehs1x)、修复前FAIL、桌面回归归档至C:/Users/22474/.codex/visualizations/2026/09/02/01a060fc-2a45-7682-98ee-bbe692929f04/priceai-k4-e5-c，复现命令和完整边界见docs/testing/consumer-preview.md。页面脚本异常0、外部页面请求阻断0，无真实依赖/生产操作，不读取.env.local。
- 定向107项（含隔离7项）、全量1359 passed / 1 skipped，lint/typecheck/脚本语法/diff/敏感检查通过。本轮标准npm.cmd run build在无.env/凭据、无preview开关且网络保护开启的同盘实体依赖副本完整通过（首个依赖junction尝试被Turbopack边界拒绝，未改构建配置）；记录见本地build-result.json/build.log。仅本轮最小产品修复与浏览器脚本/文档；最终收尾按独立授权提交，不启动E5-D/E5-E。四商品、全部异常URL、product_only混入、超长文本、真机/系统弹层及生产验收仍未关闭。开工时本地main/origin跟踪引用相同，但GitHub只读查询连接重置，远程同步未独立确认。

## K4-E5-B 桌面搜索与Compare真实交互验收

- 复用E5-A安全离线环境与现有两款fixture，仅新增scripts/consumer-desktop.cjs及测试文档，无正式UI、价格、Score/AI、匹配、来源或Sync改动。
- 本机Edge 159.0.4402.72、1280×720真实运行20场景PASS：搜索/加入两件、返回继续添加、非首规格、排序/筛选/重搜、详情viewVariant与Compare显式规格隔离、刷新/后退/前进、移除并清理自身规格、保留另一商品显式选择、重新加入与重复URL去重、原生已加入切换、无报价和跨商品无效规格刷新降级。默认自动选择不写为显式选择；iPhone256黑色¥7,599/68分，512白色¥6,500/73分，来源仍为演示。
- 真实截图及JSON归档至C:/Users/22474/.codex/visualizations/2026/09/02/01a060fc-2a45-7682-98ee-bbe692929f04/priceai-k4-e5-b/run-SLWq9Y，复现和逐项范围见docs/testing/consumer-preview.md；每步记录URL/商品/规格/表格。页面脚本异常0、外部页面请求阻断0、无页面级横向溢出；未连接生产或真实API，实际preload及生产禁用由隔离回归复核。
- 定向107项（含隔离7项）、全量1359 passed / 1 skipped，lint/typecheck/脚本语法/diff/敏感检查通过；仅脚本和文档，本轮未执行标准Build，不将E5-A构建证据写成本轮Build PASS。最终收尾复核真实Edge证据与三个文件，无运行逻辑修复；不启动E5-C。
- K4-B桌面上述闭环已验收，完整多端验收不关闭。无product_only fixture的浏览器混入场景BLOCKED；4商品上限、全部异常组合、移动触控/滚动/焦点与完整视觉仍待验收。E5-C按本轮任务负责独立移动端验收；真实AI、生产缓存、平台及数据库验收继续保留。

## K4-E5-A 离线消费者浏览器环境与首轮Smoke（2026-12-18）

- 已建立仅本地开发/测试可用的输入替换及独立启动器，复用正式四页UI、匹配/价格/Score/AI事实和URL策略。临时副本白名单复制源码，不复制.env文件或继承生产凭据；同盘node_modules junction和独立.next，server preload拒绝远程TCP/fetch/UDP，浏览器route只允许本地3415。生产或缺少实际guard标记时拒绝启用；无开关行为保持原路径。不存在新增公开测试路由。启动/安全范围详见docs/testing/consumer-preview.md。
- Catalog使用两款合成fixture；第二规格价格不同、第三规格无报价；第二商品模拟recorded并保持顶栏离线声明。图片none、历史空、平台未启用且零请求；AI使用现有fallback并绕过生产缓存及模型调用，数据库和Sync另行拒绝。fixture不证明SKU数据或授权能力，诊断明确offline_fixture。
- 初次CUA工具因CreateProcessWithLogonW failed:3无法初始化；改用playwright-core和本机Edge。初次临时副本跨C/D盘造成Webpack入口500，改为同盘独立副本后修复。最终Edge无头真实Smoke：1280×720/390×844，各四页共8项通过，首页搜索、详情规格按钮、Compare规格按钮和移动内部滚动实际执行，无页面异常/页面级横向溢出、无页面外部资源请求；不把本轮Smoke扩展为完整交互或真实触控验收。
- 最终证据：C:/Users/22474/AppData/Local/Temp/priceai-consumer-smoke-h1FHEf/result.json及同目录8张PNG；已归档至C:/Users/22474/.codex/visualizations/2026/09/02/01a060fc-2a45-7682-98ee-bbe692929f04/priceai-k4-e5-a，不提交二进制。稳定证据清单、运行命令和验收边界见docs/testing/consumer-preview.md。K4-B/E3完整历史导航、异常参数、触控舒适度、所有遮挡/焦点与E5-B至F仍待独立验收；真实AI质量、生产缓存及数据库迁移待办不关闭。
- 隔离RED用例后实现，隔离7项、相关定向225项通过，全量1359 passed / 1 skipped，标准Turbopack生产Build实际通过；lint/typecheck/diff/敏感检查通过，无真实平台/AI API、生产DB/Storage或migration操作，不读取.env.local密钥。最终审查仅补文档及证据归档，运行逻辑未改，不启动E5-B。

## K4-E4 消费者中文与移动触控局部优化（2026-12-18）

- 仅修改展示文案与样式：搜索/详情/Compare中的Catalog改为按上下文使用已收录报价/记录，平台标识改为报价平台；共享offer-provenance只改返回文案，不改分类、readiness或用途逻辑。demo/recorded/unknown、非实时、算法基准、参考价限制和优惠条件原意保留，内部字段/URL/schema不改。
- 搜索商品卡的关键来源、Score说明和价格限制从10–11px调整为现有text-xs/leading-5及slate-600；详情来源说明同样调整，条件优惠说明使用text-xs，不统一放大全部辅助标签。Compare添加仅移动端显示的左右滑动提示，保留原overflow-x-auto、44rem表格和固定首列；移除商品按钮、返回添加入口、历史/展开及平台跳转按钮明确至少44px高度，对比栏移除按钮同时至少44px宽，使用原文档流与间距，无绝对定位扩大热区。
- RED三个展示失败测试后修复，新增readability.test.tsx验证中文/演示边界、表格提示和移除触控类；更新受影响的既有文案断言。UI及Compare/Search/Detail定向171项通过，全量1352 passed / 1 skipped（显式本地镜像集成测试），lint/typecheck/diff与敏感检查通过。变更不涉及价格选择、评分公式、AI、Provenance分类、SKU Evidence、Sync或viewVariant/Compare URL规则。
- 标准Turbopack Build在本轮执行环境实际完整成功（编译、TypeScript、页面数据、静态生成与优化），不沿用历史构建证据。代码/离线与Build通过不代表浏览器通过：未访问生产依赖页面，1280px/390px、滚动发现性、真实触控范围、遮挡/溢出与历史导航均未实测，K4-B/K4-E3待办保留。
- 最终收尾核对20个文件（10个展示文件、9个测试文件、1个能力矩阵），仅文案和样式，无新增运行代码修复；复用本轮已完成的171项定向、1352 passed / 1 skipped、lint/typecheck及标准Build成功证据，重新检查diff和敏感信息通过，.env.local未跟踪。K4-E5仍需最小安全隔离的正式搜索/详情/Compare入口、确定性fixture及对Catalog/图片/平台/AI/缓存的外部IO隔离后再做实际浏览器验收；本轮不建立该环境、不启动K4-E5。无真实平台/AI API、生产DB/Storage或migration操作，不读取.env.local内容。

## K4-E3 详情页查看规格连续性（2026-12-18）

- 搜索卡的商品/标题/详情/历史链接传递viewVariant=当前展示Variant，并保留compare及variant.<slug>；详情GET表单切换查看规格，缺参仍用旧首Variant。viewVariant只决定查看目标，不改Compare显式规格。重复/空/跨Product/已不存在参数在外部依赖查询前安全降级，不借其他规格报价、Score、AI或历史。
- 将K4-B原有唯一且归属Product的Variant查找原样提取resolveCatalogVariant，Compare和详情复用，未改默认排序或价格策略。详情同一目标调用scoreCatalogVariant、getProductInsight、getVariantPriceHistoryViewModel和图片resolver；报价投影独立复用K2-B uses.compare，不以Score或AI资格替代。Score-null保护与AI独立admission/hash/cache保持原实现，显示层过滤报价不修改原AI输入。
- 历史原Repository已有variant_id等值查询，无Product级补图表或跨规格回退；本轮仅将查询目标改为当前有效Variant。无记录沿用原中性状态，来源说明不改。详情一次读取getProducts并解析当前Product及Compare可选商品，替代旧getProductBySlug内部同一全目录读取，不增加平台请求。
- 详情加入Compare时仅新加入商品写入当前有效规格，既有显式选择保持原值；其他商品及数量/去重规则沿用K4-E2。已有对比规格与查看规格不同时提示先移除再加入；增加现有CompareBar和返回搜索入口，无新全局状态。切换表单以URL目标作为select key，避免默认值更新后保留旧选中状态；真实刷新/前进后退仍待浏览器验证。
- RED复现非首规格后修复；实际搜索卡URL→详情的离线数据流验证512GB规格/价格/Score及历史目标，另测非首规格cache/generation/fallback键与factsHash、无效/重复身份、无合格价、Compare保留其他商品与查看/对比规格分离。相关定向229项通过，全量1349 passed / 1 skipped（显式本地镜像集成测试），lint/typecheck/diff及敏感检查通过，.env.local未跟踪。
- Codex标准Build此前在沙箱内外遇到既有Turbopack globals.css子进程连接前exit 0 / Failed to write app endpoint /page，未改配置；最终收尾用户本轮明确确认当前K4-E3十二个文件在Windows标准npm.cmd run build完整成功，采用该人工构建证据。复核定向229项、全量1349 passed / 1 skipped、lint/typecheck/diff和敏感检查通过，运行代码未再修改。无安全隔离的正式详情浏览器入口，1280px/390px、K4-E3规格实际点击、刷新/前进后退、移动触控/滚动/遮挡未验收；不将离线测试或Build称为浏览器PASS，K4-B待办保留。代码/离线接线完成，不代表真实AI质量/生产缓存验收完成，不启动K4-E4。无migration、生产数据库/Storage/真实平台或AI API请求，不读取.env.local内容。

## K4-E2 搜索与Compare URL操作连续性（2026-12-18）

- 修复Compare返回搜索添加商品时丢失选择、搜索提交/排序/筛选/品类切换丢失显式规格、开始对比链接仅携带商品列表、搜索移除商品遗留规格参数的断点。沿用compare/products与variant.<slug> URL契约，无全局状态或新增价格选择策略；显式选择继续由原buildCompareProducts验证归属，新增商品使用原确定性默认，删除只清理自身规格。
- compareVariantContext/appendCompareVariants仅传输所选商品参数；重复Variant参数转为显式空值以保持无效状态，未知/跨Product规格不被修复成默认有效价格。ProductSearchQuery新增compareVariants仅作URL展示上下文，搜索匹配、排序、Score/AI不消费它作为事实或规格授权。
- RED复现返回搜索断点后修复，新增往返/重复商品/非法及跨Product规格测试；全量1337 passed / 1 skipped，lint/typecheck/diff及安全检查通过。K4-B价格准入、SKU/Provenance/Score/AI/Sync策略不改，PDD/淘宝参考价不进入Compare，无migration/生产DB/Storage/真实API操作，不读取.env.local内容。
- 浏览器验收仍blocked：仓库现有dev/live-offers-preview只隔离报价卡，尚无覆盖正式Compare与搜索往返的安全隔离浏览器环境；正式路由依赖Catalog/可选平台，未通过访问生产依赖来验收。1280px/390px、实际点击/刷新/前进后退/触控滚动/遮挡和溢出均未验证，离线URL与静态渲染测试不代表浏览器PASS，也不关闭K4-B待办。
- Codex标准Build此前在沙箱内外均遇到既有Turbopack globals.css子进程连接前exit 0 / Failed to write app endpoint /page，未修改配置；最终收尾用户本轮明确确认最新K4-E2代码在Windows标准npm.cmd run build完整成功，采用该人工构建证据。最终复核范围仅11个相关文件，Compare定向33项、全量1337 passed / 1 skipped、lint/typecheck/diff及敏感信息检查通过；运行代码未再修改，.env.local未跟踪。状态为代码与离线回归完成、Windows Build用户确认通过、真实浏览器验收仍待完成，不启动K4-E3。K4-E3可复用variant.<slug>、显式无效值保留及既有归属验证，但本轮未实现详情页规格连续性。

## K4-E1 首页信息可信度局部优化（2026-12-15）

- 仅调整首页推荐/今日关注、分类入口及推荐文案，不改首页结构、商品图片、搜索入口、购物发现、排序及去重。复用searchCatalog现有selectedVariantId/lowestOffer/valueScore；getHomeProductDetails只呈现同Product目标Variant的报价及既有分数，不另选低价规格、不重算Score，无合格报价保留商品并显示中性状态。
- 非首Variant最低价离线fixture验证512GB白色规格、价格与scoreCatalogVariant同目标结果一致，渲染不修改输入；移除“起”以表达已展示规格对应金额。跨Variant不继承演示来源：报价复用catalogOfferSourceLabel，评分演示提示复用hasDemonstrationCatalogOffers；mock/seed明确演示，catalog/platform_sync保留非实时记录语义，unknown未获合格报价，不生成默认价格或0分。
- 手机入口保留；现有导航中的planned品类按统一注册表状态显示“即将支持”的非链接状态，不维护另一套支持状态、不启用新品类。无热度证据的“当前热门/热门值得买”改为“按PriceAI评分整理/已收录商品推荐”，排序算法不变。
- RED阶段11项失败后最小修复；新增8项首页展示用例，首页测试38项通过，包含手机价格/Compare/Score/AI/详情回归的定向248项通过，全量1331 passed / 1 skipped（显式本地镜像集成测试）。lint/typecheck/diff及敏感信息检查通过，.env.local未被Git跟踪。
- Codex标准Turbopack build此前在沙箱内外均遇到globals.css子进程连接前exit 0 / Failed to write app endpoint /page，未改构建配置；最终收尾用户本轮明确确认当前K4-E1八个文件在Windows标准npm.cmd run build完整成功，采用该人工构建证据。未建立或访问会连接生产依赖的首页预览，1280px/390px浏览器视觉验收未完成；静态测试不代表视觉PASS。
- 最终范围复核仅8个相关文件，定向248项、全量1331 passed / 1 skipped、lint/typecheck/diff与敏感信息检查再次通过；收尾未修改运行代码。代码/离线范围完成，不启动K4-E2。无migration、生产数据库/Storage/真实平台/AI请求；Matcher、Provenance、价格用途、SKU Evidence、Score/AI和Sync策略均未改。首页到详情的规格延续仍由后续独立任务处理，本轮只修首页自身规格/报价一致性；K4-B浏览器、真实AI质量与生产缓存验证待办保留，不能据此宣称生产验收完成。

审查：2026-12-09；基线 `06d8116`。主入口：[项目主规划](priceai-master-plan.md)。本表是能力状态唯一事实表，新增任务先查询对应 ID。

## 状态及证据定义

- `completed`：表内限定范围的行为已实现，有代码与已知验收证据；不等于整个平台可公开交付。
- `partial`：闭环中的部分能力存在，仍需具体扩展。
- `missing`：当前调用链没有该能力。
- `blocked`：外部授权、数据或执行条件阻塞；不要用重写已完成代码替代解决阻塞。
- `needs_verification`：已有代码或历史报告，但当前目标环境/实际效果缺少证据。

独立记录五个维度：C=代码路径已核读；O=离线测试；R=真实平台/远程验证；D=目标 commit 已部署；P=可公开交付。
记号：✓=本轮核读代码或有明确本地执行证据；H=用户历史验收报告、本轮未复核；?=无当前证据；—=该行不适用。O✓引用同一代码基线此前实际运行的 980 passed / 1 skipped，不表示本轮重新运行。集成测试默认跳过，不包含在这次真实环境证明中。
本轮未连接远程数据库、平台或 Vercel。D/P 不得由 push、文件存在或测试 fixture 推断。公开交付还须检查该功能完整依赖，不可将 C/O/R/D/P 合并成一个百分比。

## 消费者与核心领域

| ID / 能力范围 | 状态 | 实际入口和已核读行为 / 测试证据 | C/O/R/D/P | 剩余风险与下一步 |
| --- | --- | --- | --- | --- |
| WEB-01 手机消费者页面 | completed | `src/app/{page,search/page,products/[slug]/page,compare/page,rankings/phones/page}.tsx`；对应 page.test.tsx、search-ui.test.tsx 验证来源/空状态；历史桌面/390px 验收 | ✓/✓/H/?/? | 完成的是现有手机范围，新增类目不自动继承 UI 适用性 |
| WEB-02 显式规格选择与跨页一致性 | partial | K4-B Compare通过URL显式选择Variant、默认目录首规格，K2-B compare资格仅选该Variant报价；详情/榜单仍取首Variant | ✓/✓/—/?/? | Compare已接线待验收；跨搜索/详情的规格状态仍未统一，浏览器操作待验证 |
| WEB-03 全品类导航/筛选/对比/榜单 | partial | `search/category-context.ts`识别多个类目但只有 phone matcher；`ranking/categories.ts`其他类目 coming_soon；Compare 仍有芯片/电池列 | ✓/✓/—/?/? | 类目识别不是商品支持；K1-A、K4-A |
| CAT-01 手机 Catalog 持久读模型 | completed | `catalog/repository.ts`并行读三表、`mapper.ts`保持 nullable/source；生产失败抛错，开发才显式 Mock fallback；repository/mapper.test.ts | ✓/✓/H/?/? | 不重新开发生产 fail-closed；当前数据真实性仍由每条来源决定 |
| CAT-02 大目录查询能力 | partial | getProducts 全量读三表并在内存关联；getProductBySlug 也加载全目录 | ✓/✓/—/?/? | 不是查询分页/搜索索引服务；K4-B 基于测量优化，不能宣称已具备大规模性能 |
| CAT-03 通用 Product/Variant 属性 | partial | K1-B `types/catalog-attributes.ts`、`catalog/attributes.ts`与`phone-attributes.ts`提供版本化只读契约/手机投影；旧 DTO 和数据库仍仅 phone；attributes/phone-attributes 测试覆盖离线品类隔离、精度、身份和空值 | ✓/✓/—/—/— | 数据库与运行 reader/writer 未切换；[演进设计](../architecture/catalog-attribute-schema-evolution.md)待独立实施，不自动启用新品类 |
| CAT-04 Nullable facts 与持久 provenance | completed | `20261206122826...sql`放宽四事实字段、source whitelist/default unknown；mapper保留null；seed.sql显式source=seed；nullable migration/seed-contract.test.ts | ✓/✓/H/?/? | 用户报告 seed Offer 24/history 15 正确；当前远程 history登记状态仍须另核实，不能重跑历史SQL |

## 数据、识别与价格

| ID / 能力范围 | 状态 | 实际入口和已核读行为 / 测试证据 | C/O/R/D/P | 剩余风险与下一步 |
| MATCH-01 文本不能确权 Variant | completed | `matching/evidence.ts`、`search/products.ts` comparable gate；evidence/product-search/compare 测试 | ✓/✓/—/?/? | 所有新调用方必须使用现有 gate，不另造 UI-only 判断 |
| MATCH-02 手机完整 SKU—价格证据契约 | completed | `matchPhoneSkuEvidence`要求真实SKU身份、完整属性、同SKU无条件价格；sku-evidence.test.ts覆盖单Variant也拒绝不完整证据 | ✓/✓/?/?/? | 测试证明规则，不证明任何真实平台已提供这种数据 |
| MATCH-03 多品类匹配策略 | partial | K2-A1 category-policy.ts 已提供纯调度及现有手机兼容桥，43项定向测试；K2-A2另有纯离线通用证据评估及服装反例，正式SKU契约仍仅手机，消费者/Sync未接线 | ✓/✓/—/—/— | K2-A2负责非手机离线证据策略；planned仍不能正式执行，不能把手机文本规则套到其他类目 |
| TRUST-01 Canonical provenance / Fact Usage | completed | `catalog/provenance.ts`识别demo/recorded/verified/live/unknown；unknown非展示用途fail closed；provenance.test.ts | ✓/✓/—/?/? | catalog/platform_sync价格可作已收录比较，不等于实时核验；legacy Seed兼容仍在，移除须专门证据 |
| TRUST-02 字段级来源证明与授权台账 | partial | source whitelist与使用policy已有；尚无跨平台/品类的权限、期限、证据责任人统一台账 | ✓/✓/?/?/? | source字符串不是授权文件或独立核验记录；K3-A |
| IND-01 Provider indicator display-only | completed | `platforms/indicator-policy.ts`仅允许display；PDD两提示、淘宝annual/30d推广量独立；indicator-policy/search-ui测试 | ✓/✓/H/?/? | 不重复做销量隔离；新字段需明确语义再准入 |
| PRICE-01 三层价格与条件/新鲜度展示 | completed | `search/products.ts`只选可比Variant实时价；PDD/TB live组件分普通/条件价；service保留缓存fetchedAt；对应测试 | ✓/✓/H/?/? | 完成当前商品级参考范围，不代表全网最低价或真实SKU覆盖 |
| PRICE-02 通用币种/单位价/套装条件模型 | partial | K2-B pricing/observation.ts观测/用途契约及精确CNY单位价；K4-A仅将catalogSort/catalogFilter接入正式/search手机Catalog价格选择 | ✓/✓/—/—/— | 首页/Compare/Score/AI/Sync及live价格未接新契约；仅CNY、count/g/kg，单位价不证明同SKU；待页面验收/部署 |
| PDD-01 官方商品级参考链路 | partial | Client search/recommend→relevance→selector→live card；goodsSign不再映射SKU；Client/adapter/live/coverage测试 | ✓/✓/H/?/? | 既往真实调用用户报告存在；当前授权、真实首屏覆盖率未确认；K3-A/B |
| PDD-02 真实同规格SKU报价 | blocked | 当前解析器不产出完整SKU属性与绑定价格；Phone契约不能补出上游数据 | ✓/✓/H/—/— | BL-02；暂停无依据接口开发，保留参考价 |
| TB-01 官方商品级参考链路 | partial | material Client→strict Product Match→mapper→按item ID去重→card；client/adapter/live测试 | ✓/✓/H/?/? | 当前权利/额度及真实覆盖率待验证，不能由凭据或账号名推定 |
| TB-02 真实同规格SKU报价 | blocked | 当前物料路径variantId=null，不提供可靠结构化SKU—价格证明 | ✓/✓/?/—/— | 未获得可用官方数据前不开发猜测链路 |
| JD-01 真实接入 | blocked | `unsupported-platform-adapter.ts`的JdPlatformAdapter仍抛unavailable；registry.test.ts | ✓/✓/—/—/— | 授权用途限制历史结论；无真实实现，不把Mock京东当接入；BL-03 |
| DIAG-01 聚合覆盖率漏斗 | completed | `live-coverage-diagnostics.ts`区分响应行/配对/页面；缓存原始数量null；live-coverage-diagnostics.test.ts | ✓/✓/?/?/? | reference统计不含旧recall/SKU辅助请求；不能给生产所有请求背书 |
| DIAG-02 默认关闭的首屏执行器 | completed | `controlled-search-diagnostic.ts`与transport出口每平台1/总2、许可、Abort、source分离；14项离线测试 | ✓/✓/?/?/? | 已推送06d8116；不自动运行，无公开入口；真实执行仍需单独批准 |
| DIAG-03 当前真实覆盖率 | needs_verification | 有执行器但没有本轮真实平台首屏报告 | ✓/✓/?/?/? | K3-B；不能把离线数量写作生产指标 |

## 决策与治理基础设施

| ID / 能力范围 | 状态 | 实际入口和已核读行为 / 测试证据 | C/O/R/D/P | 剩余风险与下一步 |
| SCORE-01 手机公式/readiness | completed | `scoring/value-score.ts`保持既有公式；readiness拒绝不可信/缺失事实；after-sales=90标为算法基准；readiness/value-score测试 | ✓/✓/—/?/? | 当前演示Score可用，不是平台真实评分；价格基准和performance不能直接跨类目 |
| SCORE-02 全品类评分适用策略 | partial | K4-C1消费者Score及K4-C2 AI facts均委托catalog-score.ts/K2-C，详情null评分保护保留 | ✓/✓/—/—/— | 仅手机；其他品类无策略，当前K4-C2构建/部署待验证 |
| AI-01 已准入Offer事实/缓存 | completed | K4-C2正式buildProductFacts复用K2-C及K2-B aiPriceFact，v2准入快照/hash、cache前gate；原bounded upsert不变 | ✓/✓/H/?/? | v2一次性新键，不回退旧键；Windows构建用户已确认，无真实模型/生产缓存验证 |
| AI-02 通用属性与购买建议质量 | partial | K4-C2已将K2-C属性快照接入正式AI输入及缓存；仅手机规范属性 | ✓/✓/?/?/? | 非手机仍未启用；无真实模型质量/浏览器验收，不能推断合身/功效/健康或供应端SKU |
| HIST-01 价格历史来源表达 | completed | history mapper保留source，presentation区分demo/同步/unknown；history相关测试 | ✓/✓/H/?/? | 图表有实现不代表存在真实历史序列；不同价格条件序列未来应隔离 |
| SYNC-01 Trust Gate / writer | completed | plan检查平台、来源、SKU/结构化Variant和链接；writer区分mock/platform_sync与null；catalog-sync测试 | ✓/✓/H/?/? | gate是已有防线；不是所有未来来源的完整SKU授权证明 |
| SYNC-02 真实平台正式Offer供给 | blocked | PDD product_only/preview边界，淘宝product_only，JD unavailable；runner拒绝不具备写入能力的来源 | ✓/✓/?/—/— | 不启动正式同步任务；dry-run仍可能写run审计，不等于零DB操作 |
| IMG-01 Candidate/review/promotion | completed | candidate/review-service、原子RPC、primary events；review/promotion/并发测试；历史远程小米15人工验收 | ✓/✓/H/?/? | 仅人工审批/晋升，不能重复建自动审批 |
| IMG-02 Discovery/去重/抑制/整理 | completed | discovery最多10产品、每平台active3；同source拒绝抑制、容量30天cooldown；治理测试与历史6→3验收 | ✓/✓/H/?/? | 仍依赖已有品类matcher，不因全品类目标扩张平台用途 |
| IMG-03 统一resolver与可选故障降级 | completed | resolver/service/storage-resolver；Product不借Variant、图片库故障legacy/none；resolver/service/outage测试 | ✓/✓/H/?/? | Storage URL构造不检查object存在；浏览器加载失败为none，并非必然再试remote；REL-02需专门验收 |
| IMG-04 Mirror/Job/Health/Deferred GC | completed | mirror-service/downloader/job-service、health exists/显式deep、GC只分析；对应测试含固定DNS与重试 | ✓/✓/H/?/? | 完成的是服务基础设施；没有生产调度/授权镜像承诺；promotion和镜像成功独立 |
| IMG-05 平台镜像合法启用 | blocked | mirror-policy默认taobao/pdd/unknown remote_only | ✓/✓/?/—/— | BL-04；授权未确认不得启用Worker/复制第三方图片 |
| IMG-06 自有公网HTTPS完整镜像验收 | needs_verification | local-mirror-pilot.integration.test.ts显式本地开关、fixture transport；历史受控公网验证未形成这里可追溯的完整成功证据 | ✓/✓/H/?/? | 本地DB/Storage历史验收≠真实公网下载；BL-05 |
| ADMIN-01 内部图片工作台 | completed | admin/catalog-images页面/actions、签名HttpOnly Cookie与Origin检查；auth/admin测试 | ✓/✓/H/?/? | 临时内部管理员入口，不是用户注册/RBAC平台；扩运营角色另设计 |
| DB-01 迁移与最小权限治理代码 | completed | 13个本地migration、events/job ACL和复合索引、nullable/source；migration/seed tests | ✓/✓/H/?/? | 历史12/12 remote登记与后续nullable人工部署是不同证据，不能假设13/13tracking已核对 |
| DB-02 当前远程schema/history/advisor | needs_verification | 本轮只读本地文件，未运行远程introspection或advisor | ✓/—/H/?/? | 新migration前另做获批只读reconciliation，不重跑历史SQL |
| REL-01 可选依赖失败隔离 | completed | image service typed catch、live独立失败、TaobaoAbort、AIcache最终失败仍返回insight；outage/live/cache测试 | ✓/✓/H/?/? | 不是所有未来模块的故障SLO；保留生产Catalog失败不回Mock |
| OPS-01 CI/部署/监控与公开发布证据 | partial | package scripts有test/lint/typecheck/build；未见跟踪的.github工作流或vercel.json；历史Vercel部署为用户报告 | ✓/✓/H/?/? | 外部Vercel设置本轮不可见，06d8116 Ready未核实；K5证据包 |
| PLAN-01 统一进度与依赖总表 | completed | 本文及其余三份规划文档；基于实际入口、约束与断言人工核对 | ✓/—/—/—/— | 仅文档流程，本轮未提交；需要每任务持续更新，无自动强制系统 |

## 已完成历史成果的冻结范围

2A～2G 的图片生命周期/镜像基础、本地迁移治理；2H/2I 的来源展示与nullable状态；2J-1 Evidence Firewall；2J-2A～2D provenance/indicator/readiness/nullable facts；2J-3 Sync Gate；2J-4A/B 图片失败与淘宝取消；2J-5A/7A 参考报价；2J-6A Phone SKU Contract；2J-7B-1/2/3B 覆盖率修复与诊断基础：均已有对应代码/测试，不再泛化为“从零实现”任务。

冻结不代表删除风险：新缺陷使用现有能力ID登记复现；外部验证使用needs_verification任务；全品类扩展使用missing/partial任务。京东、PDD真实SKU、授权镜像仍是blocked，不以重复调查接口充当进展。

## K1-A 更新记录（2026-12-09，最终验收）

K1-A 状态：`completed`（TypeScript 注册声明与兼容接入范围）；C✓ / O✓ / R— / D? / P?。用户已确认 Windows 本地标准 build 成功；这不等于已部署或可公开交付。

- 扩展现有 `src/lib/search/category-context.ts`，没有另建重复注册表。统一 status、matcher、Variant/Score/AI/Sync 策略标识及 live reference/ranking 能力；这些是实现能力声明，不授予平台权限，也不替代各自事实准入。
- `resolveCategoryCapability()` 对未知/原型键明确返回 unsupported；原 getSearchCategory 的未知值保留无权限 all 兼容路径，绝不回退 phone。
- phones 为 supported；clothing/computers/headphones/appliances/beauty/household/food 为 planned，策略为空、能力关闭。all 是 aggregate，不是启用品类。
- `src/lib/ranking/categories.ts`从同一注册源派生原四项榜单，不增加导航、路由或新品类页面。手机已有行为保持；WEB-03 仍为 partial，MATCH-03/属性模型未因此完成。
- `category-capabilities.test.ts`新增20项RED→GREEN测试；原手机品类7项与全量回归通过。全量结果：1000 passed / 1 skipped；lint/typecheck/diff check通过。跳过的本地镜像集成测试需显式启用，本轮没有运行数据库。
- Codex 环境先前标准构建遇到既有 Turbopack globals.css 子进程在连接前退出（exit 0）错误，未修改构建配置；用户随后已确认 Windows 本地标准构建成功。
- K1-B 继续负责属性定义、手机兼容投影及数据库方案，K2负责真正的通用品类策略执行；本轮没有实现这些后续能力。
- 2K-0 四份原始规划已单独提交为 `d3df75b`。本文本节是后续K1-A证据更新，不属于该文档提交。

## K1-B 更新记录（2026-12-09，最终验收）

K1-B 状态：`completed`（纯 TS 契约、手机只读兼容投影与数据库演进设计范围；用户已确认 Windows 本地标准 build 成功）；CAT-03 整体仍为 partial，不代表已实现全品类持久化或运行策略。

- 不修改旧 Product/Variant/Offer 类型、mapper、页面或既有事实准入。新模型复用 Offer，performance 独立为 phone_v1 算法输入；原 ID、source 与 nullable facts 保留。
- Product/Variant scope、显式缺失/不适用/冲突、五类属性值、定义版本、必需性与比较语义；数量采用有界十进制字符串和精确运算，属性相等不等于 SKU 确权。
- 复用 K1-A 注册表：仅 phones 有运行 schema；食品/服装/美妆定义仅测试局部表达，planned/all/unknown 不获运行准入。
- 定向 RED→GREEN 41 项通过；全量 1041 passed / 1 skipped（118个测试文件通过、1个跳过）。lint/typecheck/diff check 通过。跳过的是须显式启用的本地镜像集成测试，本轮未运行数据库。
- Codex 环境先前标准 build 遇到既有 Turbopack `globals.css` 子进程在连接前退出（exit 0），报 `Failed to write app endpoint /page`；未改构建配置。用户随后已确认本轮 Windows 本地标准 `npm.cmd run build` 成功；这不等于本轮已验证远程数据、授权或部署。
- 数据库方案与 SQL 仅文档草案；无新增 migration，无远程操作、回填或 schema 变化。建议 K1-C 独立审批，K2-A 复用本契约进行后续离线策略开发。

## K1-C 最终验收（2026-12-11）

K1-C 本次已授权范围：`completed`（持久化准备、兼容代码、草案及核心隔离验证）；CAT-03 整体仍为 partial，不代表第二品类已上线或生产迁移已执行。

- Docker29.8.0 / 独立PostgreSQL17.11：5份相关核心迁移+演示Seed+1条合成Insight执行通过。草案连续执行两次，8个Product、8个Variant、24条Offer、15条History、1条Insight的旧值、原约束和ACL/RLS保持。未使用生产快照。
- 数据库执行发现并修复IF中CASE括号语法；中途除零注入后新增列0、恢复后4；同名错误约束拒绝且不覆盖；锁超时/释放后恢复通过；预检/后验报告及异常计数探针通过。临时容器及数据已清理，原有容器未修改。
- 完整13份Supabase迁移栈（Auth/Storage/图片RPC等）重放仍待完成；生产规模锁评估、实际writer CAS、远程schema/history核对、备份恢复与生产独立审批均未完成。核心验证不能替代这些证据。
- docs/database/drafts中的SQL仅草案，未放入supabase/migrations。仓库未发现自动数据库部署工作流，package build仅next build；未访问外部托管设置，不从Git push推断生产部署或数据库变化。
- catalog/mapper.ts显式旧字段防止新列泄漏；attribute-backfill.ts只准备补丁与NULL/旧值条件，重复no-op、冲突整份blocked，没有数据库writer。服装仅离线契约及临时表验证，保持planned；既有Matcher、Score/AI、Provenance、Sync Gate及消费者页面未改动。
- 全量1054 passed / 1 skipped（本地镜像集成测试须显式启用）；lint/typecheck/diff check通过。此前Codex内外标准build报Turbopack CSS子进程错误；用户于2026-12-11明确确认本轮Windows标准npm.cmd run build成功，本次采用该构建证据，未修改构建配置。

## K2-A1 最终验收（2026-12-11）

K2-A1 状态：completed（纯 TypeScript 调度入口及手机兼容桥范围），MATCH-03 整体仍为 partial；非手机正式策略尚未实现，未部署或接入生产调用链。

- `matching/category-policy.ts` 的 `matchCategoryProduct()` 接受显式 categoryId、一个 Catalog Product 目标、title 与可选 PhoneSkuEvidence。复用 K1-A 唯一注册表；planned、unknown/all、缺策略或 Product category 不一致时拒绝，不默认 phone。
- 依次复用 `matchPhoneCatalogProductIdentity()`、`matchVariantEvidence()` 与 `matchPhoneSkuEvidence()`。返回 Product match、诊断性 attributeMatch、完整 skuMatch，以及仅完整契约通过才非NULL的 confirmedVariantId / unconditionalSkuPrice；稳定原因沿用手机契约并补充调度拒绝原因。
- 入口不是候选集搜索或全局唯一性证明；保留原 Product matcher 的宽泛查询行为。基础属性matched不授予Variant确权。价格资格仅表示现有SKU绑定无条件价格契约通过，不等于来源已核验、授权、新鲜度、Score/AI或Sync准入。调用方未来仍须提供可信服务端来源证据，不信任客户端自报structured。
- `category-policy.test.ts` 定向43项：原8款手机金样/不变性、planned/unknown/缺策略、后缀/配件/维修/模型/多型号、title-only、单Variant缺字段、SKU/价格错绑及条件价拒绝。RED占位实现28项行为失败，GREEN与全量回归通过：1097 passed / 1 skipped，跳过为显式本地镜像集成测试。
- 尚未接线：消费者搜索live selection、Catalog Sync plan/matching、Compare、Score/AI和图片Discovery全部保持原调用。后续接线须独立验收Product候选唯一性、完整证据、来源/价格用途和原金样，不能直接替换基础matcher扩大准入。
- K2-A2 复用K1-B AttributeSchema/validateAttributeSet/compareAttributeValues与本轮调度状态、分层身份结果及完整SKU—价格原则；其服装离线策略不能写入supported注册。K2-B负责条件/币种/时间/单位价，K2-C负责品类Score/AI适用性，本轮均未实施。
- 本轮无数据库/Storage/平台调用，无schema、Adapter、原Matcher、公式、Provenance、Indicator、Sync Gate或消费者页面修改。lint/typecheck/diff check通过，.env.local未跟踪，敏感模式扫描无匹配。标准build已执行但遇到既有Turbopack globals.css子进程连接前退出（exit 0），报Failed to write app endpoint /page；未改构建配置；用户于2026-12-11已明确确认本轮Windows标准npm.cmd run build成功，本次采用该构建证据，不等于已部署或实际平台验证。

## K2-A2 最终验收（2026-12-11）

本轮新增 `matching/attribute-evidence.ts` 的纯离线 `evaluateAttributeEvidence()`，MATCH-03 整体仍为 partial。无第二套调度器/运行注册表，未修改 K2-A1 或启用服装。

- 复用 K1-B AttributeSchema/AttributeBag、validateAttributeSet/compareAttributeValues 及现有 MatchStatus/MatchEvidenceSource。检查合同/证据/目标版本、category、Product归属/品牌、Product/Variant scope、必需值、显式冲突、唯一Variant与目标归属。
- Product身份使用既有明确ID/品牌与合同定义的款号/款式属性，Variant校验颜色/尺码/尺码体系；不解析标题、不猜品牌别名或跨地区尺码，不将单位换算用作身份完整证据。版本未知或不符、未知键/错scope、必需unknown/not_applicable/conflict、title_only/none及untrusted均不充分。
- 分开输出 attributeEvidence 与 skuBinding：属性相等/充分不代表供应端SKU完整；合成绑定另外检查SKU/商品关联、平台/listing/SKU三元组与无条件价格同一身份，以及有限正金额/货币代码形式。它不处理汇率、时效或真实价格授权。
- purpose固定offline_contract，confirmedVariantId/unconditionalSkuPrice类型和值恒为null，不输出正式variantId/comparablePrice。synthetic_fixture仅为调用方的合成输入声明，不是来源认证，不替代Provenance/Readiness/授权台账。
- `attribute-evidence.test.ts`内自有服装fixture与28项正反测试；初次RED14项失败，另一次RED封堵可选单位等价合同，GREEN后全量1125 passed / 1 skipped。既有43项K2-A1/手机金样及原业务回归保持；跳过为显式本地镜像集成测试。
- 未接入搜索/Compare/Score/AI/Sync；正式调度器仍拒绝planned。K2-B可复用分层状态与稳定原因码，不能直接拿离线sufficient进入价格排序或写入；后续真实接入还需来源、完整证据、品类启用和用途策略独立验收。
- lint/typecheck/diff check通过；.env.local未跟踪，敏感模式扫描无匹配。标准build已运行但遇到既有Turbopack globals.css子进程连接前退出（exit 0），报Failed to write app endpoint /page；未修改构建配置；用户已于2026-12-11明确确认针对本轮三个文件的Windows标准npm.cmd run build完整成功，本次采用该证据。无数据库/平台调用、迁移或消费者页面变更，真实平台与部署未验证。

## K2-B 实施记录（实现2026-12-11，最终验收2026-12-12）

新增纯TS `pricing/observation.ts`：PriceObservation保留Product/Variant与可选SKU证据、来源载体、价格类型/条件、计价对象/数量、抓取时间/有效期。没有平台解析器、自动抓取或数据库writer，PRICE-02整体仍partial。

- 金额为正十进制字符串，当前只支持CNY、最多12位整数/2位小数；不接受缺失、0、指数或额外精度，不做舍入/减券/汇率换算。K1-B原decimal函数仅导出重命名为parseExactPositiveDecimal，原算法/调用行为不变，避免复制精确解析规则。
- 独立返回referenceDisplay、catalogSort、catalogFilter、sameVariantComparison、compare、score、aiPriceFact各自allowed/reason；复用canonical canUseOfferFact/canUseOfferForScore与现有Score readiness。AI仅评估price事实，不授予其他AI事实或整体评分。
- observeCatalogOffer显式兼容旧Catalog隐含CNY/每件记录，source和原Offer不升级、不改写；demo保留demonstration。Catalog记录的内部比较不等于真实供应端SKU证明，skuAdmission与用途分开。只有明确选中同一Variant才能通过同规格/Compare入口。
- 可选手机SKU证据复用K2-A1一次评估，错绑/条件价格拒绝。即使live的SKU契约通过，也不新增原Provenance没有准入的正式用途；PDD/TB reference与offline_fixture不进正式比价/排序/Compare/Score/AI。K2-A2的offline输出不是本契约的资格凭证。
- now由调用方显式传入；freshness与用途分离。缓存原抓取时间不重写，缺时间/TTL为unknown，非法时间为invalid；显式expired拒绝正式用途。Catalog updatedAt只保留到独立recordedAt，不冒充observedAt；旧Catalog记录无TTL仍按原recorded政策使用，realtime始终false。live仅有合法成功观测及未过期有效期时标fresh/realtime采样，不等于已核验事实。
- 单位价复用精确解析及BigInt有理数，返回约分的numerator/denominator、currency、明确per分母和objectKey，qualification固定arithmetic_only。支持元/件、元/kg、元/100g；count不接受半件，质量与件数不互换；不同包装/单位价相近不建立同SKU关系。条件价不计算为无条件单位价。
- RED→GREEN：初始27项失败；另补计价数量与非法时钟反例2项失败后修复。另补记录更新时间不等于抓取时间的RED反例后修复；31项定向通过，全量1156 passed / 1 skipped，既有手机/K2-A1/A2/业务回归不变；跳过为显式本地镜像集成测试。
- 未接入搜索/详情/Compare/Score/AI/Sync/Adapter，未改来源/指标/匹配/评分政策、schema或页面。K2-C可复用各用途结果、demonstration/freshness/skuAdmission及原因码，仍须品类适用性和逐字段readiness，不能自动把价格资格转为评分或AI结论。
- 最终验收（2026-12-12）：31项定向、全量1156 passed / 1 skipped，lint/typecheck/diff check通过，.env.local未跟踪，敏感模式扫描无匹配。Codex先前标准build遇到既有Turbopack globals.css子进程连接前退出（exit 0）/Failed to write app endpoint /page；未改构建配置。用户已明确确认针对本轮四个文件的Windows标准npm.cmd run build完整成功，本次采用该人工构建证据。无生产、平台API或Storage操作；真实平台与部署未验证。

## K2-C 最终验收（2026-12-12）

SCORE-02 / AI-02 仍为 partial：本轮完成纯 TypeScript 品类适用性与离线属性事实入口，没有接入正式消费者、Ranking、生成、缓存或同步写入链路。

离线契约实现与测试通过，不代表正式业务路径已完成接线验收。K2-A1/A2/B/C 在已声明范围内满足 2K-2 离线基础契约阶段收口条件；不表示全品类决策、真实平台或消费者集成已交付。

- `scoring/category-policy.ts` 的 `scoreCategoryVariant()` 读取 K1-A 唯一注册表，仅明确支持且具备实际 phone_v1 策略的手机可以委托原 `scoreVariant()`。planned 返回 not_applicable，unknown/all 返回 unsupported；身份异常或事实不足返回 null 总分和稳定原因。缺评分策略不会回退手机。
- 原手机数学公式、权重、算法基准和生产调用方不改；新入口先复用 K2-B 按 Offer 检查 score 用途，然后委托原引擎与 readiness。未传观测时只投影旧 Catalog 记录；显式观测被拒绝时不会再补默认价格。来源以实际 Catalog Offer 重新判定，不接受价格观测自行替换 source；条件/参考/过期/错绑价格不能绕过。
- `ai/attribute-facts.ts` 的 `buildCategoryAttributeFacts()` 仍仅支持手机 catalog_facts 策略。复用 K1-B 手机投影、权威属性定义及 validateAttributeSet/compareAttributeValues，验证版本、Product/Variant 归属、scope、必需属性、精确一致与冲突。不解析标题、不输出供应端 confirmedVariantId 或同规格报价资格。K2-A2 的 synthetic_fixture 与 untrusted 证据拒绝；没有将该离线评估器误用为真实证据认证。
- 属性只从已校验的规范 Catalog 投影取值，不传任意 specs、额外字段或 provider indicators。Offer 字段逐项复用 Canonical Provenance/AI readiness；price 再检查 K2-B aiPriceFact。catalog/platform_sync/unknown/live_platform 不因有数字准入。字段不合格保留 null，属性不合格为空列表；仅剩算法元数据时 facts=null、状态事实不足。允许保留有独立资格的部分事实，但不授权正式推荐。
- mock/seed 的快照与 Score result 继续保留 demonstration；verified 字段仍需各自有效。performance 仅有限的 0–100 Catalog 算法输入；afterSales=90 只在 algorithmInputs/algorithmBasis 中以 priceai_uniform_algorithm_baseline、isPlatformFact=false 标明，不替代缺失 warranty/shipping。
- 新快照显式包含 contractVersion/categoryId/属性版本/证据版本/身份/逐字段 readiness/provenance；语义变化影响哈希。等值金额及数量的小数格式与对象键顺序不影响新语义快照，显示说明/spec 标签不参与；旧 Product.name 仍是手机型号身份，不能当纯展示标签任意忽略。
- `ai/facts-hash.ts` 仅提取并导出原 stable serializer 的 hashSemanticFacts；hashProductFacts 的输入类型和序列化字节不变。新属性快照未加入现有 ProductFacts，不无故失效手机旧 cache，也没有修改 prompt、AI fallback 或缓存 schema。
- TDD：首轮 RED 29 项行为失败，GREEN 后追加金额/数量格式及仅剩算法项的 RED 2 项失败并修复。59 项定向、全量 1215 passed / 1 skipped（显式本地镜像集成测试）通过；包含 8 款手机全部 Variant 的原评分金样及原 AI/cache/搜索/Compare/Sync 回归。lint/typecheck/diff check 通过。
- 本轮实际标准 `npm.cmd run build` 成功：Next.js 16.3.4 Turbopack 编译、TypeScript、页面生成与优化全部完成；最终提交审查未再修改运行代码。59 项定向与全量 1215 passed / 1 skipped、lint/typecheck/diff check 已重新执行通过。未修改构建配置；.env.local 未跟踪，敏感模式扫描无匹配。无数据库/Storage/真实平台操作，无 migration/页面/Adapter/匹配/来源/指标/评分公式改动。
- 后续仍需独立任务：消费者/Sync 接线前验收显式 Variant 上下文与新旧结果；按新品类授权数据建立实际评分适用维度及 AI 属性策略、校准和质量测试，不能仅改注册表；新的快照进入 AI/cache 时另批输入版本与兼容验收。完整 Supabase 重放、备份/恢复、远程 schema 核对及生产迁移审批仍独立阻塞，不由本轮离线通过解除。

## K4-A 手机搜索 Catalog 价格资格接线最终审查（2026-12-12）

本轮仅接线 PRICE-02 的 Catalog 价格选择切片，不表示整个 K4-A 的规格选择/跨页整合已完成。基线 ca0a95f，未访问生产或平台；离线测试不能证明生产数据覆盖率或已部署。

- `search/products.ts` 新增 `searchPhoneCatalog()` 薄封装，复用同一检索/排序实现，只在明确进入此入口时使用 K2-B。`app/search/page.tsx` 仅替换 Catalog 报价行与最终结果两处调用；初始 Product 身份检索仍用旧入口，首页也继续调用原 `searchCatalog()`。无 JSX、Matcher、品牌 alias、页面设计或平台请求改动。
- 每个归属正确的 Catalog Offer 在一次搜索调用中只评估一次：`observeCatalogOffer()` → `evaluatePriceObservation()`。`catalogSort` 控制最低 Catalog 报价及排序；独立的 `catalogFilter` 控制价格区间筛选，不用 sort 权限替代 filter。筛选用中间值不新增到公开 ProductSearchRow。返回原 Offer、Variant ID 与 source，不改写数据。
- 原 DTO 的普通 Catalog 记录只能表达既有隐含 CNY/每件记录语义，复用 K2-B 的显式 legacy 投影；没有新造币种授权、真实供应端 SKU、平台抓取时间或优惠适用性。updatedAt 仍仅保留为 recordedAt，observedAt/validUntil 为 null，评价时钟不是抓取时间。catalog/platform_sync 仅为已收录记录，mock/seed 仍为演示，不升级实时核验。
- 当前 Offer DTO 无独立条件/币种/TTL 字段，本轮不扩展模型、不把原价差或券额推导为到手价。条件/参考/过期/offline 投影拒绝测试通过测试替身验证真实 K2-B gate 的接线，不能宣称当前 DTO 已能保存这些字段或平台具备完整 SKU 能力。将来需表达新的 Catalog 价格类型时，必须先明确上游契约，不能继续无条件套 legacy 投影。
- PDD/Taobao product-level 结果保持独立展示，variantId=null/title-only 不能进入价格指标；现有 live comparable gate 未改、未接新价格契约，也未新增真实 SKU 来源。保留既有选中 Variant 边界，不因接线扩大 live 权限。
- 接线前后金样：6 种来源（mock/seed/catalog/platform_sync/verified_platform/unknown）×18 组查询/品牌/价格/分数筛选及全部6种排序，共108组完整行对比全部一致；包含数量、顺序、原 Offer/Variant、最低价、Score、rating/sales、来源与缺失状态。旧首页入口单独验证不受新资格拒绝影响。测试均为自有离线数据。
- 明确的安全纠正：三位小数等不满足 K2-B 金额契约、Product/Variant/Offer 错绑、非支持品类价格不再参与新入口的最低价/筛选/排序；可选下一条合格记录，无合格记录时价格 null。无价格筛选时保留 Product，不回退未知或参考报价；有价格筛选时排除无资格记录。这些为异常 DTO 反例，未核实生产存在此类数据，不声称真实生产价格发生改变。
- 不改 Score 选择/数学公式、AI facts/hash、Compare、Sync、Provenance、Evidence、Readiness、图片或任何数据库路径。卡片的其他现有展示/购买参考仍按原 presentation/Compare policy；本轮不是所有报价派生语义的全链路接线，后续需独立审查，不能把这两项用途通过外推为 Compare/Score/AI 通过。
- TDD：新接线测试 RED 9 项失败、实际搜索页 RED 1 项失败后实现；新增价格接线24项，加原搜索/页面共73项通过。全量1240 passed / 1 skipped（显式本地镜像集成测试），lint/typecheck/标准Turbopack build/diff check通过；无凭据模式匹配，.env.local未跟踪。页面测试mock Repository及平台，不调用真实API。未进行真实浏览器截图或远程验证。
- 最终审查重新运行全量1240 passed / 1 skipped、lint、typecheck、标准Turbopack build和diff check，均通过；范围仅本轮5个文件。1280px/390px正式搜索浏览器验收未验证：本机未发现3000–3002监听服务，正式/search默认会按配置读取Supabase并可能调用平台，现有纯fixture预览仅覆盖报价卡，不是安全的正式搜索预览。为遵守禁止生产访问/API请求边界，未启动该路径，不以静态测试替代视觉验收。
- 尚未接线：Compare、Score/AI、Catalog Sync、详情/榜单/首页、live价格及单位价格展示；需按独立范围验收，不能自动开启planned品类。后续K4-B复用searchPhoneCatalog、独立catalogSort/catalogFilter判定及selectedVariantId与原Offer归属，不从参考价推断规格或扩大事实用途；正式价格与用户规格选择的一致性仍需独立接线验收。

## K4-B Compare规格上下文与价格接线最终审查（2026-12-13）

- Compare URL 使用 `variant.<productSlug>=<Variant ID>` 保存显式规格，普通GET表单更新；刷新/分享/返回使用URL状态，无并行localStorage状态。缺省按Variant ID稳定排序选首项，不追价；重复参数、空值、过期/跨Product ID保持invalid，不自动回退。选项与其他商品的显式参数保留在更新表单及移除链接中；重新从搜索加入使用默认规则，页面明确提示。
- `buildCompareProducts` 仅在supported手机品类处理当前选定Variant，复用observeCatalogOffer/evaluatePriceObservation的uses.compare。只统计该规格合格报价，不借其他Variant；归属错绑、非法精度、unknown/live来源拒绝。无价为null并显示中性提示；recorded/demo保持原标签。现有DTO仍仅支持legacy普通Catalog记录，条件/参考投影拒绝为离线测试替身，不宣称新增上游条件字段。
- 不接收live listing，不修改Matcher、Evidence、Provenance、Indicator、Score公式、AI facts或Sync。Score仍对当前选定原Variant调用既有引擎，不将价格筛选结果改写为评分输入。规格切换引起对应Variant分数变化属于显式上下文变化。
- 兼容差异明确：原来跨Variant取最低价，改为稳定默认或用户选择；报价数量从全Product改为当前Variant。既有6条报价金样变为当前规格3条；原低价自动切换用例改为显式选择。添加/移除/4件限制的既有测试保持，页面增加移除及返回搜索入口，未重构其他页面。
- 首轮规格测试RED4项；另补数据库行顺序反例RED后修正。新增14项上下文测试及2项页面静态表单测试；全量1256 passed / 1 skipped，typecheck/lint/diff检查通过。页面测试mock Repository，不访问生产。覆盖来源、条件投影、错绑、无价、URL恢复、无效/重复参数；静态测试不等于真实浏览器交互。
- 浏览器1280px/390px、原生返回/选择器点击与布局未验证：没有经确认的隔离Compare预览，正式页面可能读取生产配置，本轮不启动该路径。表格继续使用已有局部横向滚动，不宣称移动端视觉验收通过。
- Codex标准Build曾遇到既有Turbopack globals.css子进程连接前exit 0、Failed to write app endpoint /page；沙箱外同命令也失败，未改构建配置。用户于本轮明确确认针对当前K4-B八个文件的Windows标准npm.cmd run build完整成功，本次采用该人工构建证据，最终审查未修改运行代码。全量1256 passed / 1 skipped、lint/typecheck/diff检查再次通过。
- 最终浏览器能力核查：Computer Use已初始化并枚举应用，未返回可用浏览器窗口；已有Vitest fixture替换Repository，可复用静态页面验证，但没有隔离的Compare浏览器预览入口。未为验收新增大型预览系统，也未启动可能访问生产配置的正式页面。桌面/移动端、选择器点击及真实历史导航保持未验证，不以静态测试或工具初始化宣称浏览器PASS。
- 生产/部署/真实平台均未验证；未执行migration、数据库/Storage或平台操作。后续跨搜索/详情的规格上下文和Score/AI/Sync新契约接线仍独立待办；K4-C须复用当前URL选择、Product/Variant/Offer归属与uses.compare资格，先补隔离浏览器验证，不自行启动下一阶段。

## K4-C1 消费者Score品类与价格资格接线（2026-12-13，未提交）

### 2026-12-15首次最终审查：停止提交（历史阻塞，后续保护见下）

- 新增同一catalog-score.test.ts内的纯离线冲突复现：可信来源标签的异常价格1.001使新Score=null，但旧buildProductFacts仍返回valueScore=95、lowestPrice=1.001。使用内存cache fixture验证getProductInsight可在不生成/写入时直接返回旧建议；真实ProductInsightPanel静态渲染仍含95/100与“综合性价比较高”。这是缺陷特征测试，测试通过不表示该安全边界通过。
- 实际代码路径为详情页scoreCatalogVariant与getProductInsight并行，后者buildProductFacts→旧hash→cache命中或fallback，面板不校验与当前Score一致性。verified样本不触发演示免责声明；演示声明本身也不能解决评分矛盾。正常手机facts/hash兼容仍成立。
- 限定证据：以上是合成异常DTO及内存缓存，不是真实平台/生产数据；当前本地migration的offers.price为numeric(12,2)，通常不直接保留三位小数，所以不能断言生产已出现该样本或冲突。尽管如此，消费者应用层通路缺少过渡保护，按最终验收要求作为阻塞保留，不推送未解决的边界。
- 最小后续方案需独立确认：在详情页交付AI建议前，根据同一Product/Variant的新Score/readiness检查兼容性，冲突时返回明确的建议暂不可用状态，并覆盖cache命中与fallback两条路径；不得放宽Score，不能仅加演示文案。完整AI price/attribute gate与语义hash接线留给K4-C2，不改历史cache数据或重构schema。
- 本次全量1279 passed / 1 skipped，typecheck、lint、diff检查通过；仍仅8个K4-C1文件。Windows本轮Build尚未收到实际成功确认，不能记录PASS；不沿用前阶段Build。K4-B浏览器仍未验证。未改运行逻辑、缓存实现、评分公式或现有安全策略，未commit/push。

- 新增纯薄入口 `scoring/catalog-score.ts` 的 scoreCatalogVariant(product, variantId)，仅将旧phone类别映射到已有phones注册ID、传入当前目标及评价时钟，委托K2-C scoreCategoryVariant。不补默认Variant、不重写任何来源/证据/评分规则。
- 正式调用方：search/products.ts（搜索及首页复用）、compare/compare-products.ts（用户选定Variant）、商品详情和手机榜单（保留各自当前首Variant上下文）。不改变规格选择范围；榜单缺少Variant时安全返回null。原scoreVariant公式/权重/Readiness和K2-C源码均不变。
- K2-C独立检查supported/策略、Product/Variant/Offer归属、K2-B uses.score以及逐事实readiness，再调用原数学引擎。不得复用catalogSort或compare许可；新增测试将compare保留允许、仅拒绝score，正式搜索与Compare均返回null。选定Variant的Offer需要额外纯内存Score评估，不增加任何API/数据库请求，K4-A调用次数测试据此区分两个用途阶段。
- 8款手机全部Variant合法金样总分不变；商品参考/条件价格、不完整title-only SKU投影、错绑、非法金额、缺rating/sales、planned/unknown、缺评分策略拒绝。条件与SKU反例为显式测试投影，不宣称旧Offer DTO具备新增字段或平台提供真实SKU。无合格事实为null，不借另一个Variant；售后90仍仅原有isPlatformFact=false算法基准。
- 安全纠正：过去直接调用数学引擎可能接受正数但精度非法、身份错绑或品类不适用的输入；消费者入口现拒绝。合法Catalog demo/recorded原政策不变，recorded不因有数字获得Score资格。此为合成异常样本证据，未核实生产存在异常数据。
- AI buildProductFacts、AI生成、facts hash及缓存写入完全未改，仍调用旧引擎，合法手机AI字节兼容测试通过。异常数据下消费者分数可能与旧AI快照不同，这是尚未接线的边界，留给独立K4-C2，不由本轮自动改变缓存事实或生成行为。
- TDD：首轮RED3项行为失败后接线；新增22项正式入口测试，通过原手机金样、搜索/Compare gate与AI/cache不变性。定向评分/搜索/Compare/AI共222项通过；全量1278 passed / 1 skipped（显式本地镜像集成测试），lint/typecheck/diff检查通过。K4-B浏览器交互仍未验证，本轮未标为PASS。
- 标准Turbopack build已执行，沙箱内外均遇到既有globals.css子进程连接前退出exit 0 / Failed to write app endpoint /page；未修改构建配置，不记Build PASS，需Windows独立复核。无migration/生产数据库/Storage/真实平台请求；.env.local未跟踪，敏感模式扫描无匹配。未commit/push，不启动K4-C2。

### K4-C1 详情页AI过渡保护与最终验收（2026-12-15）

- 运行代码仅在详情页增加交付保护：复用同一product/variant的scoreCatalogVariant结果，仅status=supported且total非null才调用getProductInsight。拒绝时在进入服务前短路为null，显示“当前评分事实不足或未通过资格检查，AI购买建议暂不可用”，不调用缓存、生成或fallback，不将评分补0，不改写或删缓存。
- 新增insight-consistency.test.tsx，复用正式详情页、实际AI服务/fallback/面板，用mock Repository及内存cache/generator替代所有外部IO。RED四条异常/错归属页面用例失败后修复；7项覆盖cache、generation、fallback各自的拒绝/正常行为及另一Variant不能授权当前目标。正常路径保持相同productId/variantId/factsHash，演示声明继续显示。
- 旧buildProductFacts与cache底层未改，所以原冲突特征测试仍能复现服务级95分；消费者详情页在Score=null时现已拒绝进入这条路径。这不等于K4-C2完成：仍未对Score可用时全部AI价格/属性事实逐字段重新准入，未比较任意旧生成文本与新事实，非null分数/事实变化的一致性和语义hash接线需独立验收。
- 本轮修复涉及详情页、一个新增测试文件与能力矩阵；加既有未提交K4-C1文件共9个。定向Score/AI/cache/详情145项通过，全量1286 passed / 1 skipped，lint/typecheck/diff与敏感模式检查通过；.env.local未跟踪，无生产、Storage或真实平台请求。无评分公式、Provenance、SKU Evidence、数据库或缓存架构改动。
- Codex标准Build曾在沙箱内外遇到既有Turbopack globals.css子进程连接前exit 0 / Failed to write app endpoint /page，未改构建配置；用户本轮已明确确认当前最新K4-C1代码在Windows标准npm.cmd run build完整成功，本次采用该人工构建证据，最终收尾未再修改运行代码。全量1286 passed / 1 skipped、lint/typecheck/diff与敏感信息检查再次通过；范围恰为9个K4-C1文件。目标null-Score交付阻塞通过离线修复验收；不代表完整K4-C2 AI准入已接线，K4-B浏览器待办仍未验证。未访问生产/Storage/真实平台，不自行启动K4-C2。


## K4-D Catalog Sync 品类与完整SKU最小接线（2026-12-15）

- 真实调用链：runner → Adapter（product_only请求前拒绝）→ normalize → plan/既有严格Product与Variant匹配 → Sync Trust Gate → service持久化前重新构建审核计划 → Repository Offer/History。dry-run仅生成preview，不写Offer/History；既有runner批次审计仍可能写数据库，本轮未运行真实runner。
- 实际缺口：Sync原先仅检查结构化属性和externalVariantId存在，没有完整供应端SKU—价格绑定；未消费统一品类注册的Sync策略；直接service入口缺少product_only阻断；持久化将preview直接视为写许可。本轮仅修复这些位置，不重写matcher或信任策略。
- matching/plan复用K1-A supported/phone_trust_gate与K2-A1 matchCategoryProduct，真实来源必须满足既有matchPhoneSkuEvidence完整契约，并核对platform、externalProductId、externalSkuId、目标Variant和无条件金额。缺失/冲突/title-only/单Variant证据不足均拒绝，新增稳定sync_sku_*原因码。service在写入前复用原plan重审，拒绝篡改身份/金额/来源/URL的preview，使用权威Catalog对象写入。
- K2-A2是planned品类离线属性契约，不授予Sync资格，故不接入正式写入；K2-B的display/sort/filter/compare/score/AI用途没有Sync写权限，不能替代Trust Gate，也没有为产生代码调用而重复计算消费端资格。
- Mock仍兼容原有明确演示同步路径，不因jd/taobao/pdd平台名升级来源；真实SKU新增可选证据载体，无任何真实Adapter自动填充或新增请求。PDD/Taobao仍product_only，JD保持不可用。合成完整fixture通过仅证明契约行为，不证明真实平台数据/授权具备能力。底层Repository是内部IO原语，当前正式调用只来自重审后的service，不作为独立准入API。
- RED三个真实缺口用例失败后修复；新增21项离线Sync契约测试，Sync/手机匹配定向203项通过，全量1323 passed / 1 skipped（显式本地镜像集成测试），lint/typecheck/diff通过。标准Turbopack build在沙箱内外均遇到globals.css子进程连接前exit 0 / Failed to write app endpoint /page，未改配置，Build未通过，需本轮Windows独立复核。
- 最终收尾：用户本轮明确确认当前K4-D代码在Windows标准npm.cmd run build完整成功，采用该人工构建证据；Codex此前的Turbopack环境失败保留上述记录，不修改构建配置。最终复核定向203项、全量1323 passed / 1 skipped、lint/typecheck/diff及敏感信息检查通过，范围仅8个相关文件，未再修改运行代码。当前结论仅为正式代码接线和离线验收通过，不代表生产Sync或真实平台SKU能力已验收。
- 未读取.env.local内容，未执行migration、生产DB/Storage/真实平台请求，无消费者、Score/AI、Provenance、Evidence原策略改动。K4-E需先明确范围并保留K4-B真实浏览器交互、真实AI质量/生产缓存独立验收；涉及生产持久化或真实平台能力的交付，仍受完整Supabase迁移重放、备份恢复、远程schema核验、独立审批及平台授权/完整SKU证据阻塞，不因本轮Sync fixture通过关闭。

## K4-C2 正式AI事实与缓存接线最终审查（2026-12-15）

- 正式getProductInsight→buildProductFacts复用K2-C buildCategoryAttributeFacts/observeCatalogAttributes，价格独立读K2-B uses.aiPriceFact，评分复用scoreCatalogVariant；不修改原K2-B/K2-C/Provenance/Indicator/Evidence。Product中的规范Variant为权威目标，Offer归属、属性版本/scope/完整度/冲突由原契约检查，不接受live listing或title-only作为确权。
- getProductInsight在初始化默认Repository和查缓存前验证当前facts：正式Score、准入属性及AI价格均具备资格才能交付推荐；否则中性不可用，不读写cache、不生成。fallback也执行同一admission。K4-C1详情页Score短路原样保留；Score有效不替代AI用途。缺字段保留null，算法售后90仍非平台事实。
- ProductFacts新增admission v2，包含Product/Variant/category、规范Offer IDs、属性契约版本、来源及逐字段readiness/assessment。仅投影已准入手机型号/容量/颜色/地区/成色，任意product.specs文本和provider indicators不进入AI。安全纠正：自由文本芯片等尚无属性准入定义的参数不再传入，建议可能更保守；无合格事实时不可用，不保证旧自然语言输出逐字相同。
- 显式缓存兼容取舍：旧facts/hash缺少本轮版本与用途证据，正式v2键一次性变化，不回退查询旧键、不删旧行、不批量清空。原Repository/unique/upsert/bounded retry不改；相同v2语义后续可命中。无admission的手工历史facts仍可用原序列化工具，不表示正式服务会回退其旧键。
- 重要身份/价格/属性/来源/readiness变化失效；v2 hash规范化Offer顺序，K2-C规范数量小数与属性顺序，spec显示标签不参与。Product.name仍是型号身份。内部Offer ID变化有意影响key。测试证明旧key留存但不被查、首次miss后可复用、来源撤销后拒绝查缓存；不让缓存shape校验替代当前资格。
- RED首轮9项失败后实现，新增16项正式接线/缓存测试。更新旧95分阻塞用例为服务层拒绝，旧哈希断言明确区分legacy serializer与v2键。AI/Score/详情定向111项，全量1302 passed / 1 skipped（显式本地镜像集成测试），lint/typecheck/diff通过。正常核心价格、Score、规格与demo来源回归通过；未调用真实AI或电商API，不宣称模型文本质量已验收。
- Codex标准Turbopack build曾在沙箱内外遇到既有globals.css子进程连接前exit 0 / Failed to write app endpoint /page，未修改配置；用户于本轮明确确认针对当前K4-C2八个文件的最新Windows标准npm.cmd run build完整成功，本次采用该人工构建证据。最终审查不再修改运行代码，重新执行定向111项、全量1302 passed / 1 skipped、lint/typecheck/diff和安全检查，均通过。
- 必须独立区分：代码/离线测试通过、Windows Build用户确认通过；真实AI生成质量尚未验证、生产缓存兼容尚未验证、K4-B浏览器验收尚未完成、部署状态未核验。正常输入安全不等于模型购买建议质量不变，v2一次性缓存miss可能增加部署后生成次数。共8个相关文件；无migration/生产/Storage操作，未读取.env.local内容，不自行启动K4-D。
