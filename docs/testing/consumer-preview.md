# 离线消费者浏览器预览

当前综合状态、逐功能“代码/离线/浏览器/生产”矩阵及发布门槛见[K4-E5-F综合验收](k4-e5-f-acceptance.md)。以下各阶段保留历史证据快照；旧BLOCKED/待办应结合后续阶段的限定补验判断，不扩大为全平台或生产PASS。

## K4-E5-D 边界条件验收

复现：`npm run preview:offline -- --boundaries`，另一个终端运行 `node scripts/consumer-boundaries.cjs`。该显式场景参数只传入经过E5-A保护的子进程；默认双商品fixture和普通生产路径不变。只有development/test、实际网络preload及离线开关全部通过，才允许边界fixture生效。新增两项测试验证单独边界开关无效、生产拒绝及参考卡与Catalog Offers分离。

边界fixture沿用旧两款商品，并最小增加已有Mock中的华为、OPPO、vivo三款，合计五款用于验证正式上限4。iPhone额外六条参考报价使用synthetic-reference标识、合成测试标题/店铺、无图片/跳转、variantId=null、title_only Product证据、无SKU证据。普通参考价100–105、拼团条件参考价50–55分别展示；固定时间为合成fixture时间，不代表实际抓取。source=live仅复用现有展示DTO形状，顶栏、标题及本JSON的offline_fixture共同明确其合成身份，不是平台权限或实时数据证明；不写入Catalog Offer。

本机Edge 159.0.4402.72，1280×720和390×844（后者isMobile/hasTouch=true），各12类场景，共24 PASS、0 FAIL：

- 六条商品级参考卡原生展开3→6、收起6→3，商品级及拼团条件说明保留；搜索卡Score仍73、价格仍6500，Compare当前512GB价格仍6500，没有使用100元参考价。手机收起按钮高度至少44px并实际tap，截图已人工检查。
- 前四件可正常加入，第五件原生提示上限；已加入按钮原生移除后可添加第五件。直接超限/重复products URL只渲染前四个唯一商品，合法显式规格保留。
- 不存在、跨商品、重复或空Variant参数与正常商品混合，刷新后无效规格仍无价格，另一商品正常；无效/跨商品/重复viewVariant不给详情价格/评分资格。
- 不存在Product路径404；不完整products/重复商品/遗留其他商品variant参数不增添商品，返回搜索清理孤立参数；异常详情后退/前进恢复异常/合法状态；无报价规格不借用其他规格价格。

失败独立记录FAIL、URL、原因与截图，测试不会自动修复状态；场景独立导航以便继续收集其他边界结果。不使用固定等待或修改应用内部状态伪造通过。

证据：`C:/Users/22474/.codex/visualizations/2026/09/02/01a060fc-2a45-7682-98ee-bbe692929f04/priceai-k4-e5-d/run-fIK4rq/result.json`及expanded-1280.png/expanded-390.png；每项含URL、规格控件及Compare表文本。外部页面请求阻断0、脚本异常0；无真实平台/AI/数据库/Storage/缓存或Sync操作。远程GitHub只读查询仍失败，本地main与origin跟踪引用同为1c9410f，不作为远程同步独立证据。

新增隔离测试后全量1361通过/1按设计跳过，lint、typecheck及脚本语法通过；标准Turbopack Build在无.env/凭据、网络保护开启且无预览开关的实体副本完整成功，记录位于上述归档父目录build-result.json/build.log。未发现产品业务漏洞，正式匹配、价格、Score/AI及Sync策略未改；唯一服务改动是在已守护的离线分支注入参考fixture。

范围边界：本轮只对PDD形状参考卡做展开浏览器验证，淘宝独立展开NOT RUN；AI实际生成/缓存和Sync writer的动态浏览器验证NOT RUN，不能从UI隔离结果推断为真实平台/生产写入验收。金额和身份的已有准入回归继续通过，未做无限字符串枚举、所有URL排列、所有四商品规格排列或真实手机硬件验收。E5-E/E5-F继续保留这些适用待办及生产前置条件，不因本轮24项通过关闭MVP验收。最终收尾按独立授权提交，不启动后续阶段。

仅供本地开发/自动化测试，不授予真实平台或生产数据访问许可。

1. 安装仓库依赖，电脑需有 Microsoft Edge（Smoke 使用 playwright-core，不下载浏览器）。
2. 执行 `npm run preview:offline`，访问 `http://127.0.0.1:3415`。
3. 另一个终端执行 `npm run smoke:offline`。截图及 JSON 写到系统临时目录，命令输出确切路径。
4. 关闭服务后可删除启动器创建的 `D:\Projects\priceai-consumer-preview-*` 中对应的本轮副本；不要删除仓库或其他开发资源。

启动器在仓库同盘创建一次性副本，仅复制明确列出的源码、公开资源和无密钥配置，不复制/读取 `.env*`、`.git`、`.vercel`，不继承平台/AI/Supabase/proxy环境变量。依赖通过本机junction复用，临时副本有自己的 `.next`。预览使用 Next dev webpack 以规避 Windows 跨盘/子进程问题；正式标准 Turbopack Build 不改。

启用必须同时满足 development/test、PRICEAI_OFFLINE_PREVIEW=1、启动器安装的环境标记及进程内网络保护标记。生产模式即使传入开关也抛错；无开关不替换正式行为。不要手工在普通开发服务器上伪造开关。

服务器 preload 在连接前拒绝非loopback TCP/fetch、远程命名管道及UDP；loopback/本机IPC用于Next本地服务和worker，不代表允许访问本机代理转发外部服务。Supabase读取与Catalog Sync入口另行拒绝离线依赖/写入。浏览器 route 在发送前仅允许127.0.0.1:3415，阻断其他页面资源请求。网络guard是本地测试工具，不是面向敌对代码的OS安全沙箱。

正式首页、搜索、详情、Compare原UI和策略被复用；只替换外部输入：两款确定性商品、多个规格和不同价格、无报价规格、演示及模拟recorded来源。模拟recorded也属于合成数据，页面顶部始终标明离线测试，不能当真实同步记录。图片均为none占位；平台返回空结果并报告未启用；历史为空，不编造趋势；AI使用原可信facts的确定性fallback，生产缓存/生成接口在构造前短路（本地null-cache，不读写任何后端缓存）。

Smoke覆盖1280×720及390×844四页、非首规格、双商品Compare、页面级溢出、首页搜索/详情与Compare按钮、移动表格程序化滚动及页面异常/外部资源拒绝。它不是完整E5-B至E5-F验收：真实触控舒适度、历史导航、全部异常状态、模型质量及生产缓存仍需独立验证。Next开发指示器可能出现在截图角落，不代表生产UI。

后续最小分工：E5-B补Search→Compare往返/增删/刷新历史；E5-C补详情viewVariant与Compare显式选择全部异常场景；E5-D逐页长文本/滚动/焦点及触控实测；E5-E失败状态和来源/价格展示；E5-F汇总验收证据及发布门槛，不执行生产操作。

## K4-E5-A 验收证据

实际执行 `npm run preview:offline` 与 `npm run smoke:offline`，使用本机 Microsoft Edge 无头浏览器（playwright-core），不是静态 HTML 检查。浏览器关闭后台联网、组件更新与首次启动流程，禁用 Service Worker；页面请求仅允许本地测试服务。服务器使用实际加载的 preload，缺少进程内保护标记时拒绝测试模式。

最终原始记录位于 `C:/Users/22474/AppData/Local/Temp/priceai-consumer-smoke-h1FHEf`。已核对并复制到稳定本地归档：`C:/Users/22474/.codex/visualizations/2026/09/02/01a060fc-2a45-7682-98ee-bbe692929f04/priceai-k4-e5-a`。归档不进入 Git，项目仅提交本摘要与可复现脚本。

证据清单：`result.json`，以及 `home-1280.png`、`home-390.png`、`search-1280.png`、`search-390.png`、`detail-1280.png`、`detail-390.png`、`compare-1280.png`、`compare-390.png`。截图为完整页面，1280/390表示视口宽度，不表示完整截图高度。

| 视口 | 页面 | 实际通过范围 |
| --- | --- | --- |
| 1280×720、390×844 | 首页、搜索、非首规格详情、双商品Compare（共8项） | HTTP 200、离线声明、无页面脚本异常、无页面级横向溢出 |
| 两种视口 | 首页、详情、Compare | 搜索提交、详情规格切换、Compare规格更新及显式选择提示 |
| 390×844 | Compare | 滑动提示可见、表格容器程序化横向滚动成功 |

记录标记 `source=offline_fixture`、`externalRequestsSent=0`。脚本会在出现任何被拦截的页面资源请求或页面脚本异常时失败；服务端外联由连接/fetch保护拒绝。这不是操作系统级的全部网络流量审计，不能据此声称验证了任意敌对代码或浏览器后台进程的所有网络行为。

本轮隔离测试7项、相关定向测试225项通过；全量1359项通过、1项按设计跳过；lint、typecheck、标准Turbopack Build、diff与敏感信息检查通过。最终收尾仅补充文档和本地证据归档，未修改运行逻辑，复用本轮上述验证结果。

仍未验收：完整Compare增删闭环、刷新和前进后退、全部异常Variant参数、真实触控舒适性、焦点及键盘操作、全部遮挡/视觉细节与完整响应式表现；真实AI质量、生产缓存、真实平台与生产数据库也未验证。K4-B/E3仅本次脚本覆盖的操作具有Smoke证据，完整浏览器验收不关闭。

## K4-E5-B 桌面搜索与Compare操作闭环

在一个终端执行 `npm run preview:offline`，另一个终端执行 `node scripts/consumer-desktop.cjs`。沿用E5-A启动器、实际preload和正式页面，不增加fixture、不修改产品代码或安全策略。脚本输出系统临时证据目录；退出码非0表示失败，失败时保存当时URL、DOM关键状态和failure.png，后续依赖步骤不得当作通过。不要使用普通开发服务替代离线启动器。

本轮真实运行Microsoft Edge 159.0.4402.72（playwright-core，无头），视口1280×720，20个场景全部PASS。Browser插件未提供，按本任务指定方式直接运行本机Edge。每步检查当前URL、商品和显式规格参数、规格控件及对比表数据，无页面级横向溢出或页面脚本异常。实际操作均由输入、点击、选择、reload/goBack/goForward完成；只有重复商品和跨商品错误规格测试主动构造异常URL，不修正产品状态。

| 场景 | 结果与实际证据 |
| --- | --- |
| 01–04 首页搜索、第一件加入、搜索第二件、加入并进入Compare | PASS；选中1/4时开始对比原生禁用，使用原生搜索继续添加；两件进入后均为自动默认规格，URL未生成显式variant参数 |
| 05 非首规格与价格/Score | PASS；iPhone默认256GB黑色为¥7,599、68分；主动切为512GB白色后为¥6,500、73分，明确演示身份；未借用较低的其他规格价格 |
| 06–09 返回搜索、排序、价格筛选、重新搜索 | PASS；两个商品与显式512GB白色始终保留 |
| 10 浏览规格与Compare显式规格 | PASS；详情改看256GB黑色时，Compare仍保留512GB白色；重新进入Compare显示512GB白色 |
| 11–13 刷新、后退、前进 | PASS；刷新恢复Compare；后退恢复详情viewVariant=256GB黑色；前进恢复Compare显式512GB白色及¥6,500 |
| 14–16 显式选择另一件、删除、返回搜索重新加入 | PASS；删除iPhone清理其variant参数，保留小米及其显式规格；原生入口重新加入无重复 |
| 17/17a 重复URL和已加入按钮 | PASS；重复Product URL只渲染两件；已加入按钮原生语义是移除，再次加入不重复，另一件显式规格保持不变 |
| 18 无报价规格 | PASS；offline-unpriced-variant保持暂无数据、数据不足暂不评分，不借用其他规格¥6,500/¥7,599 |
| 19 跨商品错误Variant后刷新 | PASS；保持无效选择提示、无价格、暂不评分，不转成自动有效规格 |

最后一轮原始证据：`C:/Users/22474/AppData/Local/Temp/priceai-consumer-desktop-SLWq9Y`。稳定归档：`C:/Users/22474/.codex/visualizations/2026/09/02/01a060fc-2a45-7682-98ee-bbe692929f04/priceai-k4-e5-b/run-SLWq9Y`。包含result.json、02/04/05/15/19/20.png及对应的-viewport.png（完整页面与1280×720视口，各6张）。JSON逐项记录PASS、实际URL、Product/Variant参数、表格、截图、视口、浏览器和环境；不含平台响应或生产数据。截图已人工检查，未提交仓库。证据文件序号按执行顺序命名，包含17a后，19.png对应无报价、20.png对应错误规格。

外部页面请求阻断计数0、页面脚本异常0；服务端沿用E5-A网络保护，生产启用拒绝和依赖短路由本轮7项隔离回归复核。未访问真实平台/AI/数据库/Storage/缓存，无Sync写入。该记录不是操作系统全部网络审计。

桌面所见控件可实际点击，规格选择反馈清楚，对比表及关键来源文字未见明显截断或遮挡。完整页面截图前回到页面顶部，另保存实际视口截图，避免滚动中的sticky控件出现在长截图中部造成误读；不修改页面状态。Next开发指示器仍存在，不代表生产组件。

限制：现有fixture没有实际product_only报价，浏览器层验证其混入Compare场景为BLOCKED，既有价格准入单元回归通过不替代该浏览器场景。仅两款fixture，未验证4款上限及所有非法参数排列；未验证真实数据、模型质量或生产缓存。K4-B桌面上述闭环已有证据，完整多端验收仍未关闭。

本轮定向107项通过（含7项隔离）、全量1359通过/1按设计跳过；lint、typecheck、脚本语法、diff和敏感检查通过。仅新增浏览器脚本及更新文档，本轮未重跑标准Build；E5-A的已通过Build是前阶段证据，不声明本轮新增Build PASS。未发现需修改正式产品代码的缺陷。

E5-C待独立执行：390×844真实操作、触控与按钮遮挡、表格横向滚动和固定列、焦点/键盘、刷新与历史导航及移动长文本。不因本轮桌面结果标记移动端PASS，也不在本轮启动。

## K4-E5-C 移动视口核心操作与响应式验收

最终审查仅确认本轮Edge版本的实测结果；autoComplete历史恢复存在浏览器实现差异，不宣称其他浏览器或真实手机已验证。表单GET提交、规格身份/URL契约和数据资格均未改变，修复后提交、键盘、刷新及前进后退已通过；报价展开BLOCKED及其余待验收边界保留。

复用 `npm run preview:offline`，另一个终端运行 `node scripts/consumer-mobile.cjs`。本机Edge 159.0.4402.72无头浏览器，390×844、isMobile=true、hasTouch=true、deviceScaleFactor=1、Service Worker禁用；保留Windows Edge默认UA，不声称模拟了特定品牌真机。浏览器路由只允许127.0.0.1:3415。原预览隔离、fixture、平台/AI/缓存/数据库/Sync阻断不变。

最终18项PASS、1项BLOCKED：

| 实际浏览器场景 | 结果 |
| --- | --- |
| 01–04 首页触控搜索、结果展示、搜索按钮Tab焦点、移动筛选展开/收起和价格筛选 | PASS |
| 05–07 排序、进入非首规格详情、切换到256GB黑色、当前规格加入Compare | PASS；512GB白色¥6,500/73分，256GB黑色¥7,599/68分；viewVariant与显式Compare参数分别检查 |
| 08–10 返回搜索、添加第二件、进入Compare及切换非首规格 | PASS；iPhone显式规格保留，小米保持自动选择，未把自动选择写成显式参数 |
| 10a Compare选择器、更新按钮、移除链接的Tab焦点 | PASS；实际键盘可达、focus-visible及浏览器1px轮廓；搜索按钮2px轮廓 |
| 11–12 表格触控滚动、固定首列、滑动提示及演示/非实时来源说明 | PASS；最终滚动容器clientWidth=356、scrollWidth=704、scrollLeft从0到249；首列x均为17，页面本身无横向溢出。来源单元格14px/20px，未发生单元格内容截断 |
| 13–16 刷新、后退、前进、移除商品、返回搜索重新加入及对比栏移除 | PASS；只清理被移除商品及其规格，其他商品显式规格保留 |
| 17 无合格报价规格 | PASS；暂无数据、暂不评分，不借用其他规格价格 |
| 报价展开按钮 | BLOCKED；现有fixture仅3个已收录报价且无live报价，不存在展开控件，不新增虚构数据 |

已测24次关键目标几何：宽86–340px、高44px；检查完整进入视口及目标中心/左右三个点的elementFromPoint命中，再用Playwright tap实际触发操作。覆盖搜索、筛选、排序、详情、加入/移除、规格选择器、更新及返回入口。该检查不等于全部按钮、全部区域或真机触控舒适性通过。原生select使用selectOption与真实提交按钮，不宣称验证了手机操作系统的原生选项弹层。表格滚动使用CDP touchStart/move/end输入及逐帧推进，没有写入DOM scrollLeft来伪造通过。

真实产品缺陷与RED→GREEN：移动浏览器后退后，URL/对比表恢复256GB黑色、¥7,599/68分，下拉框却残留512GB白色。等待控件恢复仍超时，失败URL和截图已保留。根因是浏览器恢复旧的未提交表单控件值；最终仅给Compare原GET表单添加autoComplete=off及解释注释，不改变URL、身份、价格、Score或AI资格。修复后完整移动链路及原桌面20项全部通过。最初CDP合成滚动手势未滚动属于测试输入问题，换为真实触控事件序列后通过，未修改滚动组件。

稳定证据目录：`C:/Users/22474/.codex/visualizations/2026/09/02/01a060fc-2a45-7682-98ee-bbe692929f04/priceai-k4-e5-c`。最终`run-cehs1x/result.json`记录18 PASS/1 BLOCKED、实际URL/规格/表格、24条几何及命中记录、焦点、滚动前后状态、浏览器/设备参数；home.png及01/02/06/10/12/18.png为390×844截图，首页另有页面宽度断言。`red-history/result.json`和failure.png保存修复前失败，`desktop-regression.json`保存20项桌面回归。截图与验证日志仅本地归档，不提交Git。

外部页面请求阻断0、页面脚本异常0；未调用真实平台/AI、生产数据库/Storage/缓存，无Sync写入。Next开发指示器可能出现在截图角落，不能据此判断生产组件；未观察到已测操作目标被遮挡。未测超长商品名、四商品上限、product_only混入及所有异常URL；真机手指操作、软键盘/系统select弹层、舒适性、完整无障碍、真实AI、生产缓存和生产数据继续待验收。

定向107项（含隔离7项）、全量1359通过/1按设计跳过，lint/typecheck/脚本语法/diff/敏感检查通过。为避免读取.env*或继承凭据，本轮在同盘一次性白名单源码副本执行原npm.cmd run build，网络preload开启、无preview开关。首次使用依赖junction被Turbopack项目边界拒绝，改为实体依赖副本后，标准Turbopack编译、TypeScript、静态页面生成和优化完整通过，退出码0，未修改构建配置；build-result.json/build.log记录成功结果，build-attempt-1.log保留首次失败。隔离构建副本已清理，原依赖和配置未改。最终收尾按独立授权提交，不启动E5-D/E5-E。

开始本轮时工作区干净，本地main与本地origin/main引用同为e292e9c1382b3c87ae16c894aead818fa1ac1381；但GitHub只读ls-remote仍连接重置，实际远程状态未独立确认，未将跟踪引用相同表述为网络验证成功。
