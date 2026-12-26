# 工程结构与开发约定

> 下文描述当前源码和构建方式。新工程按[第十二轮架构基线](engineering-convergence.md)开发，独立建库，无旧客户端或旧数据兼容要求。下文的整份工作区保存、旧格式读取与前端权威判分不延续到新工程。

本项目的开发与维护遵循 [AGENTS.md 中的工作方式](../AGENTS.md)。

仓库根目录管理前端和构建命令，`src-tauri/` 是 Rust 工程根目录。Windows 是当前开发目标。

## 依赖与自研取舍

优先查找项目已有实现和平台 API。通用能力先评估成熟库的维护情况、许可证、包体、跨平台支持和接入成本。业务规则、交互细节或现有方案明显不合适的部分可以自研。比较时同时考虑可读性、测试成本、功能和视觉效果。性能优化以实际测量为依据。

## 前端

- `src/main.tsx` 启动 React，注册窗口关闭前的保存流程。应用布局由 `app/App.tsx` 组合，`app/persistence.ts` 负责加载工作区和服务配置。`app/autosave.ts` 只监听持久化字段，串行保存并在失败后退避重试。`app/leave.ts` 统一处理关闭与刷新确认。
- `layouts/` 放顶栏和左栏。浮窗放在 `dialogs/`。尚未确定的页面保留标题，待设计确认后再添加页面组件。
- `features/home/` 管理首页和独立布局编辑页。预览复用首页组件，草稿仅保留在编辑页。保存时通过 `home.layout` 更新工作区，桌面端按当前连接保存，Web 预览保存在本地。
- 设置搜索在 `dialogs/settingsIndex.ts` 登记每项的分类、名称、别名和条件字段的备用入口。控件通过 `settingTarget(id)` 绑定定位目标。搜索只匹配静态描述，避免索引用户资料和连接凭据。
- `features/agent/` 分开管理聊天面板、会话列表、服务配置和消息处理。`features/banks/` 管理题库卡片、详情和编辑，`features/study/` 放题目索引与学习规则，`features/plugins/` 放内置插件逻辑。
- `stores/workspace.ts` 声明应用状态。`contracts/desktop.ts` 声明跨模块接口。`services/desktop.ts` 集中封装 Tauri 调用，界面组件不直接拼接 IPC 命令。
- `styles/` 中的 `base.css` 管理主题和基础控件，`layout.css` 管理窗口与导航，`dialogs.css` 和 `agent.css` 分别管理浮窗与聊天。

## Rust

- `src-tauri/Cargo.toml` 定义一个桌面可执行目标和一个库目标。Cargo 默认从 `src/main.rs` 编译桌面程序，库入口为 `src/lib.rs`。目前只有一个主程序，不需要额外的 `src/bin/`。库代码按模块分布在源码目录中。
- `lib.rs` 负责初始化应用、注册共享状态和命令。桌面入口仅调用 `q_to_fool_lib::run()`。保留移动端入口标记，尚未配置 Android 工程。
- `commands/` 是前后端通信边界。`workspace.rs` 处理工作区读写，`agent.rs` 转发请求、取消和配置操作。
- `agent/mod.rs` 管理模型配置和请求生命周期。`agent/provider.rs` 负责地址校验、协议转换和 HTTP 通信。
- `database.rs` 负责 SQLite 存取。旧表会在事务内添加 `revision` 列，保存工作区时原子校验版本，冲突后停止写入。`credentials.rs` 单独访问 Windows 凭据管理器，密钥不写入工作区。

## 题目与题库

题库的 `meta` 独立保存学科、分类、难度和标签。题目难度用 1、2、3 表示简单、中等、困难，0 为未标注。题库难度为 0 时取已标注题目的平均等级并四舍五入。正确率按题库当前题号关联的全部已判作答计算，同一题的作答可计入多个题库。

练习页将待选设置保存在组件内，点击「开始练习」后通过 `study.configure` 一次应用题库、顺序和提交方式。每轮生成独立的 `roundId`，防止同题重练时沿用上轮的解析。通过 `study.jump` 按队列下标跳题。逐题模式调用 `study.submit`。整组模式通过 `study.draft` 按题号保存草稿，答完后调用 `study.submitAll`。所有题目判分成功后才写入本轮作答记录。交互细节见[界面规范](ui-guidelines.md)。

`study.mark` 切换收藏与错题标记。手动加入的错题保留至主动移除，移除后若再次答错且开启自动收录，会重新加入。

后续教材 PDF 和多文件导入共用 [BankImport](../src/contracts/bankImport.ts)。计划让外部 Agent 通过 MCP 调用题库查询、题目查询、生成草稿和提交草稿。草稿保留来源文件和教材页码，已有题目可直接引用题号。当前只定义了导入契约，尚未实现模型抽取、批量写入或 MCP 服务。

题型、作答记录、插件接口与 AI 判题见[题目格式](question-format.md)。

- `questions` 保存题目正文、选项、答案、解析和标签。`tags` 是题目级的 JSON 字符串数组。首次升级时为旧题目补充标签，后续通过 `question.tags` 调用 `save_question_tags` 独立保存。正整数主键是全局题号，界面显示为 `#1`。载入旧工作区时将 `Q1` 等编号转换为数字，保留原有答题记录。
- `question_banks` 保存题库名称和介绍。`bank_questions` 只保存题库编号、题号和顺序，联合主键防止同一道题重复加入同一个题库。保存题库与更新关联在同一事务中完成。
- `database/catalog.rs` 在首次建表时从 `src/features/study/catalog.json` 初始化示例数据。桌面端通过 `load_catalog` 和 `save_bank` 读写题库，工作区自动保存不复制题库内容。Web 预览使用相同示例，修改只保留在内存里。

## 个人数据库与后续团队权限

初始化与数据库配置共用 `features/setup/SetupForm.tsx`。个人资料和连接参数由 `commands/setup.rs` 写入本机 SQLite。只有成功读取远程题库和学习记录才会切换连接。数据库密码与 Agent 密钥使用不同的系统凭据条目。

个人直连由 `remote/direct.rs` 负责，使用 SQLx 的 MySQL 和 PostgreSQL 驱动。远程库的 `qtf_documents` 分别保存 `catalog` 和 `progress` 两条带版本号的记录。题库快照中每个题目仅出现一次，题库关联只保留题号。保存时检查版本，避免覆盖其他设备的修改。当前每次修改题库会写入整个题库快照，适用于个人使用。远程进度包含答题记录、收藏、待复习题号和手动错题标记。练习队列、草稿、聊天和布局留在本机。

「本地」可选 SQLite、MySQL 和 PostgreSQL。「连接远程服务端」填写服务端地址、账号和密码，通过 `ServiceAccess` 预留登录接口。注册仅在网页端进行。团队功能推迟到 Web 后端阶段。届时由服务端认证应用账号并执行权限检查。普通账号只能查看题目、刷题并访问自己的学习记录，管理员可以编辑共享题库。服务端保管数据库连接凭据，客户端不直接连接团队数据库。当前版本不提供团队登录或角色选择。

## 应用命令与 Agent

### 界面插件

`features/plugins/uiRegistry.ts` 为随应用编译的可信插件提供注册入口。在启动时调用 `registerUiPlugin`，注册表按插件 ID 去重，返回注销函数。插件页自动列出已注册项，启停使用 `plugin.enable`。Windows 版按工作区保存启用列表。未安装的插件即使有启用记录也不会被执行。

`PluginRegion` 支持顶栏菜单、工作区、左栏、页面、首页内容、个人资料、统计区域和学习热力图（`home.activity`）。插件可以渲染 `children` 来装饰原内容，也可以替换它。按注册顺序组合，后注册的插件在外层。插件可通过 `invoke` 使用应用命令。渲染异常会回退到前一层内容。参考 `compactHome.tsx`，优先使用局部样式，停用后即可还原。

这些组件和宿主运行在同一前端环境，错误边界只处理渲染失败。当前没有外部脚本加载、第三方安装入口或插件 SDK。

### 命令注册

每个可独立执行的新功能都应留出带类型的调用入口。界面、快捷键、Agent 和后续插件可共用相同的业务实现。拖动中的指针坐标、输入焦点等临时交互状态由组件维护。

1. 在 `src/contracts/desktop.ts` 声明操作名和最小输入。具体实现放在对应功能模块，使用 `src/app/commands.ts` 或 `src/app/workspaceCommands.ts` 注册。组件通过 `commands.invoke` 调用。未实现的操作仅保留类型声明，可用 `commands.has` 判断是否已接入。
2. `src/services/commands.ts` 负责应用内注册、调用和注销。动态功能停用时调用注册返回的注销函数。插件 SDK 后续再设计，内部注册表只交给宿主。
3. 开放给模型时，在 Rust 的 `agent/provider.rs` 的 `ACTIONS` 清单添加操作说明。Chat Completions 和 Responses 使用同一清单生成工具参数并过滤返回值。前端在 `src/features/agent/actions.ts` 校验目标、生成中文预览并映射到明确的应用命令。学习规则由 `features/study/study.ts` 负责。
4. 确认时重新检查服务地址、工具开关、回执和当前状态，再执行命令，将结果写回原会话。模型返回的文本不能直接传给 Tauri 命令或命令注册表。新操作应覆盖合法参数、非法参数、重复确认和状态变化测试。

例如，界面切换主题和 Agent 确认切换主题都调用 `view.theme`。模型可以提议打开数据库设置页，切换个人数据库时需要用户在设置页操作，备份恢复仍待实现。模型服务配置和密钥管理走本地专用接口。

## 构建与测试

根目录的 `scripts/tauri.mjs` 调用项目锁定的 Tauri CLI。构建时由 `src-tauri/tauri.conf.json` 先运行 `npm run build:web`，再由 Cargo 编译并嵌入前端资源。Windows 默认目标构建成功后，脚本从 Cargo 元数据定位 EXE，通过临时文件更新 `bin/windows/<profile>/`。指定其他目标或自定义 Cargo 参数时保留 Tauri 原生输出。

| 目录 | 内容 |
| --- | --- |
| `bin/` | Windows 正式版与调试版 EXE |
| `dist/` | Vite 生成的前端静态资源 |
| `node_modules/` | npm 安装的依赖 |
| `src-tauri/gen/` | Tauri 生成的配置描述文件 |
| `src-tauri/target/` | Cargo 编译缓存、库、调试符号和原始 EXE |

以上目录均由工具生成，已从 Git 排除。保留并提交 `package-lock.json` 和 `src-tauri/Cargo.lock`。应用数据独立存放在 Windows 用户应用数据目录，不使用工程目录。

前端测试放在根目录 `tests/`，运行 `npm test`。Rust 单元测试与对应模块放在一起，运行 `npm run test:rust`。按改动范围选择[针对性检查](progress.md#验证入口)。需要完整检查时，在根目录运行 `npm run check`。
