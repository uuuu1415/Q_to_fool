# 第十二轮 · 存储与增量回放实验

配套[新工程架构](engineering-convergence.md)。本轮只做设计验证。SQLite 实验使用 Python 标准库和一次性空库，回放实验只使用内存。两者均未接入桌面应用。示例只验证事务与计算语义，不构成生产 Rust 实现或三种数据库的通用 DDL。

## 一、把不可逆的经历从可重试的批次里分离

虚构场景。先记一次提示展示，再整批提交两份答案，提交成功后更正判据。每次写入都由一个权威库裁决。运行本节代码的预期结果为 `SQLite OK (3, 3, 4) (1, 1, 2)`。三个数字分别是流版本、已提交操作数、事实数。

| 故障或操作 | 检查结果 |
| --- | --- |
| 提示已展示，批次只插入第一条后抛出异常 | 另一连接只看到提示，批次流头、回执和部分事实一起回滚 |
| 一个连接已持有写事务 | 第二连接立即报告忙，释放后可重试 |
| 提交成功但调用方没有得到回执 | 关闭两个连接，重新打开同一文件，以原请求取回版本 2 |
| 操作 ID 一样，答案变了 | 拒绝复用 |
| 新操作依据过期版本 | 拒绝覆盖 |
| 新操作使用最新版本，重复提交同一步骤 | 步骤事实唯一约束拒绝第二份，流头不前进 |
| 更正已提交到版本 3，再次收到旧操作 | 返回旧回执版本 2，当前状态仍停在版本 3 |
| 另一归属重用同一字符串 ID | 两个归属各自计数 |

本例中 `scope` 是宿主已经选定的归属。生产环境不能直接采用模型或前端声称的身份。示例把正式机会编码到稳定的 fact_id 中。真实表若对事实使用随机 ID，仍需额外约束每个步骤机会只允许一次正式提交。示例请求比较采用简单的排序 JSON，正式用例由类型化输入规范化后比较；本例没有实现授权与撤销、作品引用完整性、网络服务或模型评测。

```python
from pathlib import Path
from tempfile import TemporaryDirectory
from contextlib import closing
import json
import sqlite3

# scope 代指已经解析的 (数据源, 学习者)。测试用的 A、B 均为虚构。
DDL = """
CREATE TABLE stream(scope TEXT PRIMARY KEY, rev INTEGER NOT NULL);
CREATE TABLE receipt(
  scope TEXT NOT NULL REFERENCES stream(scope),
  op TEXT NOT NULL, request TEXT NOT NULL, rev INTEGER NOT NULL,
  PRIMARY KEY(scope, op), UNIQUE(scope, rev)
);
CREATE TABLE fact(
  scope TEXT NOT NULL, rev INTEGER NOT NULL, idx INTEGER NOT NULL,
  fact_id TEXT NOT NULL, kind TEXT NOT NULL, value TEXT NOT NULL,
  PRIMARY KEY(scope, rev, idx), UNIQUE(scope, fact_id),
  FOREIGN KEY(scope, rev) REFERENCES receipt(scope, rev)
);
INSERT INTO stream VALUES ('A',0),('B',0);
"""
def connect(path):
    db = sqlite3.connect(path, isolation_level=None, timeout=0)
    db.execute("PRAGMA foreign_keys=ON")
    return db

def pack(x):
    return json.dumps(x, sort_keys=True, separators=(',', ':'), allow_nan=False)

def append(db, scope, op, base, request, facts, fail=False):
    # request 是已校验的语义请求，包含执行者和固定的对象版本。
    # facts 模拟宿主计算的结果，不允许调用者提供任意事实。
    db.execute("BEGIN IMMEDIATE")
    try:
        old = db.execute("SELECT request,rev FROM receipt WHERE scope=? AND op=?",
                         (scope,op)).fetchone()
        if old:
            if old[0] != pack(request):
                raise ValueError("op reused")
            db.execute("COMMIT")
            return old[1]
        if not facts:
            raise ValueError("empty")
        n = db.execute("UPDATE stream SET rev=rev+1 WHERE scope=? AND rev=?",
                       (scope,base)).rowcount
        if n != 1:
            raise ValueError("stale")
        rev = base+1
        db.execute("INSERT INTO receipt VALUES (?,?,?,?)",(scope,op,pack(request),rev))
        for i,(identity,kind,value) in enumerate(facts):
            db.execute("INSERT INTO fact VALUES (?,?,?,?,?,?)",
                       (scope,rev,i,identity,kind,pack(value)))
            if fail and i==0:
                raise RuntimeError("injected")
        db.execute("COMMIT")
        return rev
    except BaseException:
        if db.in_transaction:
            db.execute("ROLLBACK")
        raise

def expect(error,action):
    try:
        action()
    except error as e:
        return str(e)
    raise AssertionError("missing error")

def counts(db,scope):
    return db.execute("""SELECT rev,
        (SELECT COUNT(*) FROM receipt r WHERE r.scope=s.scope),
        (SELECT COUNT(*) FROM fact f WHERE f.scope=s.scope)
        FROM stream s WHERE scope=?""",(scope,)).fetchone()

def test(path):
    request = dict(actor="learner",activity="a1",rubric="v1",answers=[60,3])
    facts = [("a1:s1:final","submit",60),("a1:s2:final","submit",3)]
    args = ("A","op2",1,request,facts)
    with closing(connect(path)) as db, closing(connect(path)) as peer:
        db.executescript(DDL)
        append(db,"A","op1",0,{"hint":"t1"},[("shown1","shown","t1")])
        assert expect(RuntimeError,lambda: append(db,*args,fail=True))=="injected"
        assert counts(peer,"A")==(1,1,1)
        db.execute("BEGIN IMMEDIATE")
        err = expect(sqlite3.OperationalError,lambda: append(peer,*args))
        assert "locked" in err
        db.execute("ROLLBACK")
        append(peer,*args)  # 模拟 COMMIT 成功但调用方未收到回执
    with closing(connect(path)) as db:
        assert append(db,*args)==2
        assert counts(db,"A")==(2,2,3)
        assert expect(ValueError,lambda: append(db,"A","op2",1,
            dict(request,answers=[40,3]),facts))=="op reused"
        assert expect(ValueError,lambda: append(db,"A","op3",1,request,facts))=="stale"
        expect(sqlite3.IntegrityError,lambda: append(db,"A","op3",2,request,facts))
        assert counts(db,"A")==(2,2,3)
        append(db,"A","op4",2,{"revise":"v2"},[("r2","revision","v2")])
        assert append(db,*args)==2 and counts(db,"A")==(3,3,4)
        assert append(db,"B","op2",0,request,facts)==1
        assert counts(db,"B")==(1,1,2)
        assert db.execute("PRAGMA foreign_key_check").fetchall()==[]
        print("SQLite OK",counts(db,"A"),counts(db,"B"))

with TemporaryDirectory() as folder:
    test(Path(folder)/"lab.sqlite3")
```

### 有回执仍解决不了的三个窗口

| 中断点 | 确实知道什么 | 恢复动作 |
| --- | --- | --- |
| 模型已经产生结果，尚未写入权威库 | 远端模型可能已计算或计费 | 不承诺调用恰好一次。能查询供应方任务时先查询，否则说明重复调用的可能 |
| 已保存内容或展示意图，渲染前中断 | 有可恢复的内容或意图 | 不把「准备展示」当作已经阅读 |
| 已渲染，展示回报前中断 | 从库内可能看不出与上一行的区别 | 该窗口保留未知，允许用户主动重新打开，不重复派课或记一次独立验证 |

当核验目标对帮助敏感，先在设备上留可恢复的活动窗口，再记录确认。直连断开时，允许查看可用内容和继续草稿。缺少跨端确认的区间不声称完整覆盖，不据此宣布独立通过。不能把「断网未收到」写成「未展示」。

## 二、对照增量与全量计算

六次作答，每次有对错与是否可计入独立验证两个布尔值，共 4⁶ 种历史。逐个选择六个位置中的一个，将该项换成另外三种状态之一。共 4⁶ × 6 × 3 = 73,728 种变化。示例定义「连续独立答对次数」时跳过非独立答题，这只是用来检查顺序依赖的口径。

独立参照算法从完整历史重新过滤并逆向计数。增量算法复用修改位置之前的前缀，从变化处向后正向折叠。两者全部一致。若只改总量而不重新检查连续值，25,606 种变化保留错误的连续次数。预期输出为 `Replay OK 73728 stale streaks 25606`。

```python
from itertools import product

# 每项是 (更正后是否答对, 本次能否算独立)。投影的三个值是
# 正式正确数、独立作答数、最近连续独立答对次数。非独立答题跳过连续计数。
def rebuild(rows):
    eligible = [ok for ok, independent in rows if independent]
    tail = 0
    for ok in reversed(eligible):
        if not ok:
            break
        tail += 1
    return sum(ok for ok,_ in rows),len(eligible),tail

def advance(state, row):
    total,n,streak = state
    ok,ind = row
    if ind:
        streak = streak+1 if ok else 0
    return total+ok,n+ind,streak

options = list(product([False,True],repeat=2))
cases = naive_errors = 0
for history in product(options, repeat=6):
    prefix = [(0,0,0)]
    for row in history:
        prefix.append(advance(prefix[-1],row))
    for i,old in enumerate(history):
        for new in options:
            if old == new:
                continue
            updated = history[:i]+(new,)+history[i+1:]
            state = prefix[i]
            for row in updated[i:]:
                state = advance(state,row)
            assert state == rebuild(updated)
            naive_errors += state[2] != prefix[-1][2]
            cases += 1
print("Replay OK",cases,"stale streaks",naive_errors)
```

这只证明给定更新规则、单次替换、前缀有效时的等价性。多条迟到记录、跨题族曝光、版本升级和并发检查点失效需另验。没有用 Python 的用时推算 Rust 产品性能。

## 三、后续 Rust 与三库验收

共用输入、期望业务结果和失败分类，不要求 SQL 一样。先把第一节场景改成 Rust 集成测试。SQLite 另测进程被杀后的重开、连接切换与繁忙恢复。直连实现前先确定最低数据库版本、实际隔离级别与字符集。两种服务端驱动都要用独立连接跑以下场景。

1. 同一归属第一次建流头发生竞争，只有一个有效流头。不同归属不应共用进度锁。
2. 同一操作并发到达，同载荷取唯一回执，异载荷明确冲突。不同操作针对同一次机会时只能一个成功。
3. 持锁事务回滚、客户端在提交前后断线、连接池复用、死锁重试。恢复时必须能区分未提交、已提交和暂不能确定。
4. 在途 AI 结果遇到切库、撤权、重新编辑和判据更换，不能提交到新范围。已经成功的提交不因回执丢失再次生效。
5. 稳定标识在三库中比较一致，覆盖 Unicode、长文本、毫秒相同的操作、选项顺序、跨批分页以及题目多库引用。
6. 同一套平均速率、二分查找与整组失败场景得到相同业务视图。停用题型插件后仍能解释原判，不能重跑缺失版本的评测器来伪造历史。

## 四、与 Gemini Neon 的讨论如何改变了决定

共 12 次 Gemini Neon 高思考评审。六个初审方向，三次交叉质询，用户明确新项目边界后三次重新评审。评审使用同一份人工归纳的工程事实；源码检查和合成验证单独完成。评审数量与实测结果分开看。

| 议题 | 分歧 | 最终取舍 |
| --- | --- | --- |
| Rust 拆分 | 单包模块或多个独立包 | 新项目只把纯规则库拆开，宿主编排用例与数据库事务 |
| 数据模型 | 全事件化或只保存关键动作 | 内容和作品有独立身份，关键事实追加，设备 UI 和草稿可覆盖 |
| 事务 | 大文档按活动切片或独立事实表 | 新库直接建表，回执与正式机会分别防重 |
| 增量计算 | 每次全库计算或所有派生值打补丁 | 先用有界重算当参照，按依赖选择局部更新或后缀重算 |
| 插件 | 同环境插件能否自行声明用户独立完成 | 受信任 UI 能深度替换，不能凭来源字符串证明操作者 |
| 数据源 | 设备先写再同步或直接提交所选库 | 每个工作空间一个权威源。直连断开时不假装提交成功 |
| 存储交叉审查 | 如何约束旧写入 | 新工程不接旧命名空间，该问题从需求中删除 |
| 委托交叉审查 | 所有写都确认或放开原始写库 | 按范围持续委托业务用例，切库或撤权后重新裁决 |
| 崩溃交叉审查 | 拿到回执能否证明展示一次 | 分开持久化效果与展示接触，确认缺失保留未知 |
| 新项目内核 | 领域是否直接持有仓储 | 领域只收纯值。提交计划交给宿主短事务执行 |
| 新项目三库 | 同时实现或先验证一库 | 先统一业务测试，SQLite 先落地，直连分别实测 |
| 新项目评测 | 由插件接管最终提交或由宿主统一提交 | 插件保留输入和评测扩展，由宿主确认并归档结果 |

没有采用未经测量的万条或十万条性能门槛。先修证据被更正也不自动锁回后续页面。已完成经历保留，后续计划按最新证据和用户意愿重新选择。
