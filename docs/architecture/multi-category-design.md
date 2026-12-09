# 全品类架构设计

日期：2026-12-09；基线 `06d8116`。以下是建议契约，不是本轮新增的运行代码或数据库字段。现状与证据以[能力总表](../roadmap/capability-matrix.md)为准。

## 1. 采用渐进策略扩展，不重建平台

推荐“通用身份/来源/价格准入 + 品类属性与策略 + 平台事实映射 + 现有展示组件”。
不采用每类目复制一套页面/数据库/Adapter；也不采用单一自由JSON、宽松文本matcher和统一评分包办全部品类。

通用层负责身份归属、数据来源、用途准入、价格条件、错误状态、审计与安全；品类层决定什么属性构成同款、规格证据是否完整、能否计算单位价/评分以及展示哪些字段；平台层只提取有依据的官方事实和能力，不决定Catalog身份。

## 2. 实际链路与保留边界

现有 `/search`：parseProductSearchQuery → getProducts（三表读取）→ resolveSearchContext/filterCatalogProductsForContext → searchCatalog → 可选PDD/Taobao服务（allSettled）→ searchCatalog最终筛选排序 → 卡片/平台参考报价；图片走批量service。商品详情另读历史与AI，可能写Insight cache；普通搜索本身不写Catalog。不能把“消费者全流程只读”作为架构事实。

Sync是独立写链：Adapter → normalize → plan/Phone matcher → Trust Gate → Offer upsert/history snapshot；runner还写批次审计。图片Discovery及审核/晋升是另一条管理员写链。受控首屏诊断执行器既不走生产搜索页，也不进入这两条写链。

继续保持四类数据分离：

| 数据 | 身份与用途 |
| --- | --- |
| Catalog Product/Variant | 内部规范身份；平台listing不是Product本身 |
| Catalog Offer | 绑定明确Variant的记录；source可为demo/recorded/verified，记录不自动等于实时核验 |
| Live listing/reference | 真实平台响应可供展示；规格不明时variantId=null，仅为商品级参考 |
| Demo fixture | 测试或功能演示，不因平台名称或同步而升级真实性 |

## 3. 核心模型建议

### Product / Variant / Listing / Offer

- Product：内部ID、稳定category ID、名称、brand identity、类目定义的型号/款式身份、描述性属性。保留现有ID和slug，不用平台标题或content hash生成身份。
- Variant：productId、版本化的结构化属性集合、明确身份维度。不强迫所有商品具有容量/地区/手机performance；确实无变体的商品也要有显式、品类允许的默认可售单元，不能用“unknown规格”冒充已确认Variant。
- Listing：platform + externalProductId/query token；真实SKU ID另存，goodsSign不能充当SKU。
- Offer：只在来源、Product、完整Variant证据、SKU—价格绑定通过后建立；保留平台、卖家、外部身份、时间、来源与条件。引用关系不因价格相似而合并。
- 事实值用null表达未知；已知0与未知分开。通用属性还需区分unknown/not_applicable/conflict，而不是空字符串伪造事实。

先建立纯TS通用read-model与手机兼容投影。现有ProductVariant字段不应立即全部删除；旧手机路径通过兼容层继续工作。新属性键必须来自版本化定义，不允许UI、Adapter、AI各自解析任意字符串。

### 品类属性定义

建议每类目声明：属性键、值类型、可接受单位/枚举、必需性、身份/展示/筛选用途、结构化证据要求、标准化规则、冲突处理、定义版本。
同义词只做受控值标准化，不将品牌identity与产品线混为一谈；Xiaomi/REDMI边界继续保留。

| 品类族（长期目标，非已启用） | 典型身份/规格维度 | 需要独立防护 |
| --- | --- | --- |
| 手机数码 | 完整型号后缀、容量、颜色、地区、成色；其他数码按自身属性 | 手机规则不能套到所有数码；SKU价不能是商品最低价 |
| 服装鞋包 | 款号、颜色、尺码及尺码体系、适用款式；必要时材质/版型 | 同名颜色/尺码不一定等价；不生成无依据合身建议 |
| 美妆个护 | 品牌系列、配方/版本、色号、净含量、套装组成 | 色号/配方不同不混价；不把购物解释升级为功效事实 |
| 家电家居 | 完整型号、容量/尺寸、安装/电压/地区版本、套装/服务边界 | 包安装、以旧换新等条件与裸机价区分 |
| 日用品 | 品牌系列/货号、净含量、件数、包装与规格 | 单位换算精度、补充装与正装、混合套装 |
| 食品 | 品牌品名、配方/口味、净含量、件数及适用储存/销售条件 | 口味与组合不混；保质期/产地等缺失不编造 |

这些是待细分子类目验证的起点，不是所有子类目的统一必填清单。

## 4. 品类策略接口与平台接口的职责

扩展现有category-context为一个能力注册源，逐步供搜索、榜单、对比、Sync、图片Discovery读取。
建议接口能力包括：

```text
CategoryPolicy
  id / schemaVersion / supported
  productIdentityAttributes / requiredVariantAttributes
  normalizeQuery / matchProduct / evaluateSkuEvidence
  pricePolicy / unitPricePolicy
  scoreApplicability / aiFactPolicy
  searchFacets / compareFields / specificationPresentation
```

平台能力另行按“平台×接口×品类×授权用途”声明：product_reference、structured_sku、sku_bound_price、可展示图片、外链与字段语义。不能用category的supported=true推断平台具备SKU能力。
未知类目、未授权平台和未具备matcher的组合都不回退到phone策略。原phone matcher先包入策略入口，不为统一而重写既有严格规则。

通用流程先验证Product，再检查必需结构化属性、唯一归属、冲突、真实SKU身份与价格绑定。matchVariantEvidence只是属性匹配，不是完整供应端SKU凭证；未来正式报价路径还须执行品类完整契约，复用PhoneSkuEvidence的原则而非其字段硬编码。

## 5. 价格语义

建议建立独立PriceObservation契约（名称待实施确认）：金额、币种、计价对象/数量、普通或条件价格、条件集合、适用规格、来源、observedAt、有效期、证据版本。

- 普通商品级价格：可以展示，不能进入同规格可比最低价。
- 无条件SKU价：通过完整身份与用途gate后才有同规格资格。
- 条件优惠价：领券、会员、拼团、地区、补贴、以旧换新等分别记录，不简单相减得到最终到手价。
- 单位价格：只对可确认的净量/件数/单位换算；同时显示原包装价格和分母，缺字段则不计算。每100g与每件等不同分母不能排序比较。
- 单位价格相同或便宜不证明同款/SKU；比较单价和比较同规格是两种资格。
- 不默认汇率换算，不把不同币种直接排序；跨币种能力另行提供可追溯汇率与时间后开放。
- 历史序列以后按Variant、来源和价格条件隔离；演示/unknown历史不能构造真实市场趋势。

现有平台条件字段继续保留，由兼容投影读取；先增加TS契约与测试，再决定哪些观测确有持久化需要，避免为参考卡片一次新增大量表。

## 6. 事实、Score与AI

继续使用canonical provenance与Fact Usage：demo可演示并带声明；recorded价格只表达已收录记录；verified仍要求字段有效；unknown不能进入决策用途；provider indicators只展示。
新增字段要登记来源、语义、时间、验证状态及允许用途，不能仅因有数字获得Score/AI资格。平台授权台账与Offer.source是不同概念。

现有手机公式含手机价位基准与Catalog performance，应明确保留为phone-v1策略。全品类先增加适用性dispatcher，未校准类别返回unsupported/null，不自动使用手机公式，也不为了补足评分填默认值。after-sales=90仍是算法基准，绝不成为平台保修/售后事实。

AI只消费已准入的不可变事实快照。新类别属性、单位价、条件价、规格状态也必须逐项准入；没有资格就省略/null。现有provenance/readiness进入facts hash的行为保留；未来纳入语义性category/price/policy版本，不能把纯展示标签变化当作事实变化。
推荐、评分、AI解释可缺席：合法参考报价的展示不必等待Score或AI；AI不可反向生成Catalog、销量、rating、Product Match或授权结论。

## 7. 图片与运营能力继续共用

Product上下文只用approved product primary；明确Variant上下文才用该Variant primary，再回退Product。每个候选主图先Storage后同图remote，随后legacy/none；图片缺失不借其他商品。
这里的Storage优先是合法metadata/URL构造优先，不是对象存在性保证。现有组件加载失败为none，健康检查独立且只在admin执行；“对象丢失后自动再试远程”不能作为已实现承诺。
Live listing image永远是listing-level。审批、主图、镜像是不同维度；默认remote_only不改；Worker/GC不因全品类计划自动开启。复用Candidate治理、review/RPC、jobs、health与只读GC。

## 8. Schema与性能演进门槛

当前本地migration实际存在phone CHECK及必填storage/color/region/condition/performance，所以真正持久化第二品类最终需要独立migration，不能只改TS union。建议后续方案：版本化category/属性定义与Variant属性载体、兼容旧手机列、非手机算法输入允许不适用；具体采用受约束JSONB还是属性表以实际查询/校验需求决策，不同时引入复杂EAV和新搜索基础设施。

执行顺序必须是只读schema/history核对→备份/恢复点→新forward migration设计→本地重放/回填验证→兼容代码部署顺序→人工批准远程DDL。不得修改或重跑历史migration；nullable/provenance成果不重做；不需要立即新增job、bucket或外部平台字段。

Catalog当前全量三表加载，详情也全量加载；图片已有批量查询。扩量先测查询量/响应时间/内存，再做服务端筛选、分页、按slug读取及适当索引。不能把“图片无N+1”扩大成整个平台已具备大规模查询能力。

## 9. 第二品类的进入条件

先选择一个边界明确的子类目，而非同时接入服饰、美妆、食品全量。候选按可授权数据、型号/货号稳定性、结构化规格、价格条件复杂度、测试可标注性评价。没有官方数据也能先验证离线模型，但不能据此开放真实同规格功能。
新类别必须交付：定义版本、正反fixture、来源能力证据、空值/冲突/单位价测试、消费者降级、图像归属和数据用途回归。尚未具备数据的维度不要求虚构完整性。

## 10. K1-B 实施决策

K1-B 已新增纯 TS 属性只读契约与显式手机投影，现有消费者仍使用旧模型；没有启用其他品类。字段定义、精度/单位规则、数据库现状依赖、分步回填/约束/恢复设计及只读验证 SQL 统一维护于 [属性演进设计](catalog-attribute-schema-evolution.md)，不另建重复运行注册表。实施证据与剩余范围见能力总表 CAT-03/K1-B。
