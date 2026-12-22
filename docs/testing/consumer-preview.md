# 离线消费者浏览器预览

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
