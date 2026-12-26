# ads_web Codex 项目入口

本仓是 ADS 麦序机器人管理后台，使用 Vue 3、Vite、TypeScript 和 Element Plus。遵循 Codex 全局规则和 [ADS 公共边界](../AGENTS.md)。从本仓启动时如未加载父级文件，先补读一次。

当前用户明确指令和更深目录 `AGENTS.md` 优先于本文件。批次冻结见父级「前后端批次」。只读任务不写入。保护已有改动，无法安全分离时停止写入。未加载上级规则时不得推定 Git、worktree 或发布授权。

## Vue 职责边界

- 页面负责路由参数、区块组合和页面级协调。组件只负责单一 UI 区块及其交互。
- composable 只在存在真实复用或独立生命周期时抽取。Pinia store 只保存跨页面或跨组件状态。
- API 模块负责请求、DTO 与类型，不操作 UI。
- 命令格式、触发规则和模板 metadata 由后端维护。前端不得建立第二套业务真相。

## 页面、状态与交互

- 区分首屏关键和非关键数据。无依赖请求并发，存在真实依赖才串行。
- 独立区块维护自己的 loading、empty、error 和 retry。非关键失败不得清空其他成功结果。
- 请求被替代、页面卸载或组件销毁时，清理请求、listener、timer 和 subscription。
- 导航使用链接，操作使用按钮。表单和图标按钮具备可识别语义与键盘焦点。
- 大列表使用分页、虚拟化或其他受控渲染。不得延长全局 timeout 掩盖慢请求。
- 同一错误不得由请求层和页面重复提示。

## TypeScript 与注释

- component、composable 和 API 通过类型、命名和小函数表达职责。
- JSDoc 只说明公共契约、复杂参数或非显然副作用。template 注释只标记复杂区域。
- 异步竞态、事件监听和特殊清理时机必须说明原因与约束。
- 不执行全量自动修复。会改写源码的 `npm run lint-fix` 不作为只读验证。

## 浏览器缺陷取证

- 页面交互缺陷必须检查真实运行页面，生产缺陷同时检查生产和本地页面。仅由主智能体通过浏览器插件检查用户指定的标签页，不接管桌面。无法取证时报告缺口，继续不依赖页面的源码排查。
- 组件、状态或 API 契约可按全局规则委派独立分析。子代理不接管浏览器，不代替真实页面验收。
- 修复前记录与问题直接相关的 DOM、listener、bootstrap 和 Network 证据。证据足够后停止扩展扫描。
- 修复后复测原路径、失败路径和直接相邻交互。
- 本地 build 不证明生产静态资源、登录态、供应商响应或真实微信群效果。

## dotenv 与 Vite

- `.env` 使用 parser 支持的 `#` 注释，说明变量是 build-time 还是 runtime、生效条件和 rebuild 要求。
- `.env.example` 使用占位值并说明格式与受控来源，不写真实凭据。
- 不执行未知 `.env`。配置变更验证实际 parser 和生效阶段。

## 验证边界

- 当前 `package.json` 没有 test 或独立 typecheck script，不得虚报测试或类型检查通过。
- 仅修改 Markdown（含 `README.md` 和 `CHANGELOG.md`）不运行 `npm run build`。
- `src` 下的 Vue、TypeScript、API、store、样式变化或 Vite 配置变更时，`npm run build` 是必需的最小编译验证。在本批稳定后执行，输入变化后的重验遵循全局验证规则。
- 关键 UI 修改验证浏览器真实交互。API 同时验证请求参数、响应、权限、空数据和错误状态。
- 引入自动化测试能力前，说明依赖、范围和成本并取得确认。

## 微信 API 可视化控制台

- `public/wechat-visual-console` 是独立静态应用，不与 Vue 主站混淆，也不因位于本仓而运行 Vue build。
- 受控五资源为 `index.html`、`css/style.css`、`js/core.js`、`js/app.js`、`js/modules-bundle.js`。
- 只执行受影响资源的语法、专用 verifier 和必要浏览器验证。
- 发布前核对专用 manifest、SHA-256 和 rollback 方案，按全局要求完成独立审查。仅由获授权的主智能体执行专用目录交换和 rollback 验证流程，发布后核验受控资源与实际页面。不得调用整站 `生产一键发布.ps1`。
