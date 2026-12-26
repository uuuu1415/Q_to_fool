# 题目与作答格式

> 新项目按[第十二轮架构](engineering-convergence.md)区分题面、判据、作品和正式提交。下方现有格式仅用于读懂旧代码。版本化草案可参考题型和内容示例，无需保留旧解析器、占位列和插件接口。

## 当前实现

所有题型可用可选字段 `passage` 保存纯文本阅读材料，换行按原文保留。提问放在 `text`。留空时练习页只显示题目。

0.2026122501 沿用[单选题格式](../src/contracts/catalog.ts)。`answer` 是从 0 开始的选项下标，`why` 是原解析。其他题型在 `format` 中保存 `type` 和 `data`。SQLite 使用可空 JSON 文本列，旧题保持原样。新题型在旧表中把 `options`、`answer` 分别填成 `[]`、`0`，判分只读 `format`。

| type | data 示例 |
| --- | --- |
| multiple | `{"options":[{"id":"a","text":"甲"},{"id":"b","text":"乙"}],"answer":["a","b"]}` |
| boolean | `{"answer":false}` |
| blank | `{"answers":[["三","3"],["四","4"]]}` |
| math | `{"reference":"x=2","rubric":[{"criterion":"移项正确","points":2},{"criterion":"解得 x=2","points":1}]}` |
| plugin:demo:pair | 由 demo 插件的 pair 题型定义 |

插件在 `registerUiPlugin` 中提供 `questionTypes` 数组。每项声明局部 `id`、作答组件 `Answer({question, draft, batch, submit})` 和 `grade(question, response)`。组件从 `draft` 恢复作答，通过 `submit` 传回 JSON 值。逐题模式立即判题，整组模式下 `batch` 为真，此时只保存草稿，交卷时统一判题。`grade` 返回布尔值或 `Promise<boolean>`，宿主统一记录结果。

数学题调用设置中的 Agent 接口。模型按顺序返回各项得分和评语，本地求和，满分记为正确。请求失败可以在当前页面重新提交。所有题型都可在提交前后单独生成 AI 解析。未作答时只传题目，有草稿或已提交时附上当前作答。解析不计分，也不改写原解析。编程判题、题目录入界面及下方版本化设计尚未实现。

新作答记录保存 `correct` 和作答时的 `collect`。关闭自动收录不清空历史。自动收录的错题再次答对后移出，手动标记的错题保留至主动移除。旧作答用 `choice` 和原答案计算对错。

- 本地 SQLite 的 [questions 表](../src-tauri/src/database/catalog.sql)每题一行。`tags` 和 `options` 存 JSON 数组，`answer` 存整数，`explanation` 对应 `why`。题库通过 `bank_questions` 引用题号并记录顺序。
- 个人直连 MySQL 或 PostgreSQL 时，`qtf_documents` 的 `catalog` 和 `progress` 分别保存题库与学习进度的 JSON 快照。每个题库的 `questionIds` 只存题号。
- [catalog.json](../src/features/study/catalog.json) 是首次初始化用的示例数据。编辑它不会修改已有数据库。

## 后续版本化草案

以下格式尚未启用。保留全局数字题号和题库关联。题干采用 Markdown，公式支持 LaTeX。题型决定 `content` 的内容、`grading` 的评分规则和作答的 `response` 结构。每种题型都能单独请求 AI 解析。

### 一道数学大题

```json
{
  "schemaVersion": 2,
  "id": 119,
  "version": 1,
  "type": "math",
  "topic": "导数",
  "tags": ["求导", "极值"],
  "text": "求 $f(x)=x^2-4x+1$ 的最小值，写出过程。",
  "content": {},
  "grading": {
    "method": "ai",
    "reference": "当 x=2 时，最小值为 -3。",
    "rubric": [
      { "id": "method", "points": 3, "criterion": "通过配方、求导或其他有效方法说明为什么取得最小值" },
      { "id": "result", "points": 2, "criterion": "正确给出最小值 -3" }
    ]
  },
  "explanation": "配方得 $f(x)=(x-2)^2-3$，平方项最小为 0。"
}
```

`schemaVersion` 表示格式版本。`version` 表示该题的内容版本。修改题干、选项或判分规则时保留旧版本，历史作答继续关联当时的版本。只改标签或题库顺序不改变判分。

### 六种题型

| 题型 | 题目与评分规则 | 用户作答示例 |
| --- | --- | --- |
| 单选 `single` | 选项各有稳定 ID 和正文。匹配一个正确 ID | `{"optionId":"o2"}` |
| 多选 `multiple` | 保存正确 ID 集合。默认全对得分，忽略顺序，拒绝重复 ID | `{"optionIds":["o2","o4"]}` |
| 填空 `blank` | 题干用 `{{b1}}` 标记空位。每空保存可接受答案及匹配规则，如数值误差 | `{"blanks":{"b1":"3.14","b2":"圆周率"}}` |
| 判断 `boolean` | 保存布尔值，直接比较 | `{"value":false}` |
| 数学大题 `math` | 保存参考答案与各得分点。AI 按步骤给分，接受等价解法 | `{"work":"配方得 $(x-2)^2-3$，故最小值为 $-3$。"}` |
| 编程 `code` | 保存语言限制、输入输出样例、测试集引用和资源限制。计划由隔离的判题服务运行测试 | `{"language":"python","source":"print(sum(map(int,input().split())))"}` |

选项显示的 A、B、C 根据当前顺序产生。打乱选项不改变 ID。判分规则与参考答案只供判题端使用，后续团队版下发题目时应去掉标准答案、隐藏测试和未解锁的解析。

### 作答、判题和解析

每次提交生成唯一的 `attemptId`，保存题号、题目版本、提交时间及上表中的 `response`。判题结果单独关联这次提交。一个题目可被多个题库引用，一次提交只算一次。

- 客观题本地判分。数学大题先保存作答并标记 `pending`，再把题目、参考答案、评分细则和本次解答发送给配置的模型。返回每项得分和理由，由程序核对得分点是否齐全、分值是否越界并求和。
- 只有 `graded` 计入正确率和错题本。默认满分为正确，部分得分单独保留。模型未配置、请求失败或评分无效时保留作答，允许重试。重试沿用原提交，晚返回的旧结果不能覆盖新作答。
- 各题型都可按需生成 AI 解析。通用解析关联题号和版本，针对个人答案的讲解另关联 `attemptId`。分别保存生成内容、模型和时间，原解析保留。生成解析不触发判题，不改变分数。

### 兼容旧数据

升级前备份。旧题映射为 `single`，按旧顺序为选项生成固定 ID，将标准答案和历次作答的下标一起转换。保留原题号、题库顺序、收藏和复习状态。遇到越界下标停止迁移并报告对应题号，避免猜测答案。核对迁移前后的题数、作答数、正确率与错题列表后再切换。远程快照的并发版本号 `revision` 与题目内容版本独立。
