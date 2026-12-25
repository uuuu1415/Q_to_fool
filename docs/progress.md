# 开发进度

当前 Windows 版显示版本为 `0.2026122501`，构建版本为 `0.2026.1225+01`。本文描述仓库工作区的实现情况，不代表已经发布。后续优先级见[开发路线](roadmap.md)。

## 个人学习系统 · 设计交接

目前处于方案讨论阶段。图谱、训练引擎、学习实验室、数字孪生和题库自动进化尚未实现。接手时先读[协作规则](../AGENTS.md)，按任务选择下列文档，无需重读整段对话。

| 任务 | 入口 |
| --- | --- |
| 了解核心目标、理论与候选指标 | [个人学习模型](learning-model.md) |
| 设计首个独立页面、查找现有接口 | [知识图谱](knowledge-map.md) |
| 比较算法、管理策略分支、模拟学习路径 | [学习实验室](learning-lab.md) |
| 定义题号、版本、题族、错误概念与题库进化 | [题目生命周期](question-lifecycle.md)和[现有题目格式](question-format.md) |

**建议的下一项讨论**　用示例 #1、#3、#5 定义「一次作答能证明什么」。先区分真实记录、诊断假设、模拟预测，约定何时推荐追问、何时更新个人状态。以 #1 选 7 为例，展开答 3、答 2、已看解析及证据不足四条路径。首轮用纸面样例，不必先建数据库或接模型。

**协作切分建议**　同一任务只由一个 Agent 修改共享契约。另一方可独立准备样例、查找反例或评审。定稿后按模块并行。每轮交接只写本轮决定、修改文件、已验证内容和未决问题。尚未批准的算法参数和页面布局保留为提案。

## 当前可用

| 模块 | 已实现 | 代码入口 |
| --- | --- | --- |
| 桌面与设置 | 自定义顶栏、可调侧栏、深浅主题、可移动浮窗、设置搜索 | [布局](../src/layouts/)、[设置](../src/dialogs/Preferences.tsx) |
| 首页 | 随机哈希头像、布局编辑、刷题统计、学习热力图 | [首页](../src/features/home/Home.tsx) |
| 题库 | 新建、编辑、删除题库，按全局题号复用题目，标签与关键词组合筛选，编辑题目难度 | [题库](../src/features/banks/BankPage.tsx)、[存储](../src-tauri/src/database/catalog.rs) |
| 练习 | 选择题库和五种顺序，单栏与材料分栏，答题卡跳转，逐题或整组提交，回看本轮结果 | [练习页](../src/features/study/Practice.tsx)、[命令](../src/app/workspaceCommands.ts) |
| 收藏与错题 | 按题号、标签和关键词搜索，查看答错次数，单题或整组重练，直接移除标记。自动收录默认关闭 | [收藏夹与错题本](../src/features/study/SavedQuestions.tsx)、[学习规则](../src/features/study/study.ts) |
| 模型与插件 | 多会话聊天、兼容 Chat Completions 和 Responses 的接口、模型操作提议、内置界面和题型插件注册 | [Agent](../src/features/agent/)、[插件注册](../src/features/plugins/uiRegistry.ts) |
| 数据 | SQLite、个人直连 MySQL 和 PostgreSQL，工作区自动保存、写入冲突提示 | [工作区](../src/app/autosave.ts)、[远程存储](../src-tauri/src/remote/) |

## 接手时注意

- **题库编辑与单题编辑**　现有编辑器可以组织已有题目。完整的单题创建、正文和答案编辑仍待开发。内置示例是单选题，修改示例 JSON 不会更新已初始化的数据库。
- **判题**　单选、多选、判断、填空在本地判分。数学大题和 AI 解析已接入模型请求，真实服务的评分效果尚未验证。编程题执行与判分尚未实现。具体结构和未来草案见[题目格式](question-format.md)。
- **练习**　「跳过已完成」按全局提交记录筛选，途中切换保留草稿和原始顺序。修改题库、顺序与提交方式可取消，点击「开始练习」才重置本轮草稿。答题前后都可请求 AI 解析。整组模式切题保留草稿，筛选范围内所有题完成后才能交卷，全部判题成功才写入本次提交的记录。手动加入的错题需主动移除。
- **界面入口**　学习记录、统计分析尚无独立内容页，首页已有统计。数据管理尚未接入导入导出、备份和恢复。
- **对外能力**　[教材导入](../src/contracts/bankImport.ts)仅有类型约定。MCP 服务、第三方插件安装与 SDK、团队登录和服务端权限均未实现。Web 预览不具备桌面持久化和模型调用能力。

## 验证入口

| 改动 | 针对性检查 |
| --- | --- |
| 练习、判题、应用命令 | `node --test tests/study.test.mjs tests/commands.test.mjs` |
| 题库、标签 | `node --test tests/banks.test.mjs`，涉及 SQLite 时加跑 `npm run test:rust -- database::catalog` |
| 首页统计与热力图 | `node --test tests/home.test.mjs tests/activity.test.mjs` |
| 工作区、设置、聊天历史 | 按需选择 `tests/persistence.test.mjs`、`tests/settings.test.mjs`、`tests/history.test.mjs` |
| 桌面交互 | `npm run dev:desktop`，按[界面规范](ui-guidelines.md)检查改动区域 |

更新本文时，把已实现的行为、已知限制和仍需验证的功能分开写。版本变更以 [package.json](../package.json) 为准。
