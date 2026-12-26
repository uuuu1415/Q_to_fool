# 新工程结构

工程基线见[第十二轮](engineering-convergence.md)。当前只建两个 Cargo 包，构建一个 Windows 应用。目录按实际代码创建。

## 现有入口

| 路径 | 职责 |
| --- | --- |
| [src/main.tsx](../src/main.tsx) | 挂载 React |
| [src/app/App.tsx](../src/app/App.tsx) | 应用界面入口，暂时留空 |
| [src-tauri/Cargo.toml](../src-tauri/Cargo.toml) | Cargo workspace、宿主包、应用版本 |
| [src-tauri/tauri.conf.json](../src-tauri/tauri.conf.json) | 独立应用标识、主窗口、开发与构建入口 |
| [src-tauri/src/main.rs](../src-tauri/src/main.rs) | 桌面可执行入口 |
| [src-tauri/src/lib.rs](../src-tauri/src/lib.rs) | Tauri 装配及移动入口 |
| [learning-core](../src-tauri/crates/learning-core/src/lib.rs) | 无平台依赖的纯规则库 |
| [assessment.rs](../src-tauri/crates/learning-core/src/assessment.rs) | 作品作者、帮助条件和独立作答证据资格 |

宿主依赖内核。内核不反向依赖宿主，测试无需 WebView、数据库、模型密钥和系统时间。前端按功能组织输入和展示，不能把本地计算的得分当作权威结果。

## 学习记录与回放

| 入口 | 职责 |
| --- | --- |
| [content.rs](../src-tauri/crates/learning-core/src/content.rs) | 题面、作品、判据和分项评定 |
| [lower_bound.rs](../src-tauri/crates/learning-core/src/lower_bound.rs) | 二分查找材料、轨迹和舍弃依据的校验 |
| [activity.rs](../src-tauri/crates/learning-core/src/activity.rs) | 步骤、作品、行为顺序和改判约束 |
| [projection.rs](../src-tauri/crates/learning-core/src/projection.rs) | 无副作用地计算当前判据、首答、终答、独立资格和正式成绩 |
| [application](../src-tauri/src/application/mod.rs) · [execute](../src-tauri/src/application/execute.rs) | 绑定主体与归属，校验命令，组织批次，固定请求意图 |
| [storage](../src-tauri/src/storage/mod.rs) · [表结构](../src-tauri/src/storage/schema.sql) | 文件识别、事务、回执、流版本及约束 |
| [写入](../src-tauri/src/storage/write.rs) · [读取](../src-tauri/src/storage/read.rs) | SQLite 关系映射、不可变内容复用和按步骤有序读取 |

宿主在本地应用目录打开 `learning.sqlite3`。库标识为 `QTFL`，格式版本 2。打开第 1 版 QTFL 库时按[结构扩展脚本](../src-tauri/src/storage/structured.sql)在事务内加入材料及评定明细，已有文本编码为 JSON 字符串。其他应用的数据库仍会被拒绝。学习流按工作空间和学习者分隔。题面和判据在同一工作空间共享，同一版本不能改写正文。

### 结构化学习产物

同一套步骤、作品和评定记录承载文本、整数及二分查找。任务材料由 `Material` 指定，作品用 `Product`，判据用 `Rule`。序列化边界在 SQLite 适配器，领域规则处理有类型的值。题面或判据与作品类型不一致会拒绝写入。学生给出的错误操作保留在作品中，可以复盘。

二分任务使用非降序数组和目标值。查找第一个不小于目标值的位置，下标从 0 开始。未找到时返回数组长度。探测区间为左闭右开，答案可以等于右端点。偶数长度接受两个中央位置，不能任取其他位置。每步记录中点、更新后的区间、可选的结构化理由和自由说明，另存最终下标与整体解释。

| 在 [1,3,3,5] 中找 3 | 选择 | 舍弃依据 |
| --- | --- | --- |
| [0,4) | 中点 2，下一步 [0,2) | 值为 3，左侧可能还有 3，答案不晚于 2 |
| [0,2) | 中点 1，下一步 [0,1) | 值为 3，继续检查更早的位置 |
| [0,1) | 中点 0，下一步 [1,1) | 值为 1，排除下标 0，得到答案 1 |

`Index` 只要求结果正确。`IndexAndProof` 还要求操作完整、结构化依据正确。空数组可直接返回 0。两种判据均记录下标对错、操作和理由分项，区分缺失、错误、无法继续核验及无需提供。未给步骤时不从正确结果推断使用了二分法。自由说明供回看，不用关键词推断理解程度。

轨迹是一次封存或提交时的有序作品。每次写入仍以作品为单位记录作者和帮助条件。原始终答分项随评定一起入库，回放直接读取，首答则按查询时点的有效判据计算。跨学科验证范围是[记录、判分与回放协议的复用](../src-tauri/src/application/tests/structured.rs)。

### 写入

`LearningLog::open` 由受信任的 Rust 宿主调用。操作 ID 由调用方在发起前分配，同一学习流中保持唯一。重试 `execute` 时保留原操作 ID、操作者、基线版本与命令。回执保存意图摘要，登记时间不影响判重。

写事务先取回执，再检查流版本。请求相同返回原回执，复用 ID 改变意图报冲突。新操作共用一个修订号，按批内下标排序。作品、事件、回执与流头一起提交，整组失败时此前的封存和提示仍保留。写锁冲突返回 `Busy`，可以用同一操作重试。

### 读取与解释

- `steps(0, limit)` 按打开顺序找回步骤。下一页传上一页最后一个打开版本。用 `receipt(op)` 核对已成功的操作。
- `history(step, Some(revision))` 读到指定版本的批次结束，`None` 读到当前流头。返回的 `records` 保留原始评定、改判原因、作者、操作者与登记时间，`view()` 给出该截止位置的解释。
- `position` 是宿主记录的步骤内实际顺序。生成新作品、请求提示和展示提示时使用不同位置。展示确认可以晚到，未确认时相关作品的帮助条件为未知。复用已封存作品时沿用原始创作位置。
- 改判指向原提交的当前评定，追加新判据与原因。普通练习的 `official_result` 取当前评定，实验始终为空。重放不会重新调用模型、发布成绩或触发补课。

[事务与回放测试](../src-tauri/src/application/tests.rs)直接调用 Rust 用例。后续 Tauri 命令、Agent 和插件共用此入口，授权在宿主实施。外部评测不得持有数据库写事务。

## 扩展条件

第二个数据库通过相同业务验收后再引入适配分派。独立服务需要复用用例时再拆应用包。保留完整回放作为增量计算的对照，测出瓶颈后再做缓存。旧版细节见[历史工程约定](architecture-legacy.md)。
