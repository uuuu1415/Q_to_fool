# 全局收敛验证 · 第十一轮

配套[一次学习经历如何贯穿十轮理论](integrated-learning.md)。这是独立的合成例，专门寻找不同模块共享数据时的矛盾。概率是人为给定的演示参数，未估计任何真实用户的掌握率、遗忘率或 AI 效果。回放程序只实现样例中的判据选择与时序检查，未调用应用。

## 1. 改判让成绩提高，也可能让独立表现预测降低

同一题的封存首答为 40，看到有关提示后最终提交 60。旧答案键为 40，系统给终答判错，用户随后看过补充材料。第二天纠正答案键为 60。

| 按什么信息回答 | 首答对错 | 终答对错 | 正式提交数 | 已有补充材料接触 |
| --- | --- | --- | ---: | --- |
| 旧判已经产生，尚未展示补充材料 | 对 | 错 | 1 | 否 |
| 已展示补充材料，尚未更正 | 对 | 错 | 1 | 是 |
| 以更正键重评同一经历 | 错 | 对 | 1 | 是 |

假设潜态 M 仅有掌握、未掌握两种。先验掌握概率 0.5。独立答对的条件概率分别为 0.8 和 0.2，独立答错的条件概率分别为 0.2 和 0.8。模型只使用提示前封存的首答作这一步测量，提示后终答不额外参与这次独立诊断。提示及补充材料合起来在模型里只计一次教学阶段。这个约定不表示两种帮助有相同效果，也没有从展示事件识别到真实增益。

首答后的掌握概率为 p，未掌握者经本次教学变为掌握的概率为 g，已掌握者在教学中不退化。之后掌握者保持到第七天的概率为 r，其余不自行转入掌握。末测采用相同的假设观测参数。于是

$$
p_{\rm taught}=p+(1-p)g,\quad q=r\,p_{\rm taught},\quad
P(Y_7=1)=0.2+0.6q,\quad P(M_7=1\mid Y_7=1)=\frac{4q}{1+3q}。
$$

取 g=0.3，r=0.8。为显示错判怎样传播，假定旧模型也给首答套用了同一把错误键。

| 处理方式 | 教学前 p | 第七天答对预测 | 若第七天答对，更新后的掌握估计 |
| --- | ---: | ---: | ---: |
| 当时按旧键误认首答对 | 80.00% | 61.28% | 89.82% |
| 更正键后按独立首答错重算 | 20.00% | 41.12% | 68.48% |
| 错把辅助终答对当成独立答对 | 80.00% | 61.28% | 89.82% |
| 把同一首答更正前后的两个判断当成两次独立观察 | 50.00% | 51.20% | 81.25% |
| 把首答错和自动进错题本当成两次独立错误 | 5.88% | 36.38% | 60.03% |

若连本次活动及其教学都删除，从同一最初时点的 0.5 先验仅向前衰减七天，则预测为 44%。若只缺首答但仍经历同样教学，按这个模型计算为 51.2%。两个事实错误可能给出相同数值，单测最终数值会漏掉来源错误。

### 一次预测碰巧更准，能推翻更正吗

若末测答对，旧预测 0.6128 的平方误差约 0.150，新预测 0.4112 的平方误差约 0.347。旧预测本次甚至更接近真实表现。它不能证明 120 除以 2 等于 40，也不能证明给错键有教学收益。题目正确性按定义和运算检查。预测质量要在同一批事前封存的未来任务上比较。干预收益又需要可比对照。

第二天若重新发布预测，必须记录新的预测时点。若第七天才拿到更正，可以重算历史，但不能把重算值混进当初的事前预测成绩。未实际发布的数值都属于模拟。

## 2. Neon 提出的两组反例

### 时序未知时，给旧记录打折仍可能方向相反

设掌握者和未掌握者在无提示下答对概率分别为 0.8、0.2。假定两者看提示的概率分别为 0.1、0.9，并假定看提示后都答对。只看结果时

$$
P(+\mid M)=0.9\times0.8+0.1=0.82,\qquad
P(+\mid\neg M)=0.1\times0.2+0.9=0.92。
$$

先验 0.5 时看到正确结果，后验约为 0.471。若错误地当作无提示答对，后验变为 0.8。把正证据权重从一半降到十分之一也无法改变推断方向。这一反例只说明旧记录的独立诊断价值未被识别。旧成绩仍可按已有语义展示。它不支持「答对意味着没掌握」或「爱求助的人能力低」。

### 两组参数给出相同的第七天结果

令 p=0.2，保持其他条件不变。即刻平行测验与第七天任务均假定相同观测函数。

| 模型 | 教学转入概率 g | 保持概率 r | 教学后立即独立答对 | 第七天独立答对 |
| --- | ---: | ---: | ---: | ---: |
| 甲 | 30% | 80% | 46.4% | 41.12% |
| 乙 | 75% | 44% | 68.0% | 41.12% |

在固定起点下，第七天答对概率只能约束乘积 $r[p+(1-p)g]$。只重复这个起点和时间窗口，无法分开 g 和 r。哪怕精确知道乘积，也没告诉我们具体哪次教学起了作用。若改变起点、测量窗口、题族或帮助条件，须重新检查原观测参数能否沿用。

## 3. 六次 Gemini Neon 高思考讨论

前四次独立评审使用同一个平均速率案例。后两次把首轮有争议的建议和具体反例交回 Neon 交叉质询。以下是整合后的取舍，模型意见不作为独立验证数据。

| 讨论 | 保留的建议 | 修正或限制 |
| --- | --- | --- |
| 总架构 | 合并重复状态写入，保留知识版本及真实干预 | 允许缓存与冻结快照。不能将第七天正确直接归功于补课 |
| 数学反方 | 缺失提示会改变证据方向，保持与教学可能不可辨识 | 明确区分答对预测与答对后的掌握估计 |
| 数据契约 | 题号与作答身份分开，回放不重复行动 | 单个作答级辅助标记不够，不依赖毫秒时间确定全部顺序 |
| 教学与产品 | 允许自由求助，先验收低摩擦的证据记录 | 没有数据支持固定 5% 或 10% 的晋级门槛 |
| 实验交叉质询 | 无差异可能来自材料、样本或上限效应 | 补课胜出也可能来自多一分钟投入，不能诊断用户原先是假会 |
| 时序交叉质询 | 按作品检查提示，失败重试不清除已有暴露 | 单活动顺序无法解决跨端并发、跨题提示或历史新颖性。另查接触，缺证保留未知 |

**代码核对纠正了一个误读。** 当前程序按题号覆盖的是本轮草稿，已提交历史通过数组追加。不能把题号直接改成新的作答 ID，也没有理由把旧作答全部重写。参见[提交命令](../src/app/workspaceCommands.ts)与[练习状态](../src/features/study/study.ts)。

### 交叉质询后保留的实验问题

首个产品试验考察谁先提出验证方法。先在无正式成绩的活动中确认记录完整，之后再做随机对照。使用同一份反方材料、相同总时间、相同帮助条件，两组仅交换独立草拟和查看建议的顺序。按学习者随机分配，组间比较第七天新材料上能否自主提出有判别力的对照，事先写明两种解释、分歧预测、可行操作与结论范围。两组的初稿暴露条件不同，不能当作同口径能力前测。另报用户退出、实际求助、材料覆盖与延迟缺测。

补课是否值得单独研究。若问题是「已接受提示、改交正确的人再加一分钟微课有无价值」，可在确认题目判据且满足条件后，再随机分配补课或不补课。该比较只适用于这类人和此时的第二项决定。若要排除额外一分钟时间差，采用等时对照。若问题是原始 AI 提示的因果效果，不能只挑看完提示且改对的人来回答。即使改对后补课组胜出，也可能是原先已经理解、补课又改善了长期保持。没有显著差异更不能证明 AI 已教会所有人。

每项比较保留随机分配时的资格、实际执行、后测是否返回和评分修订。按原分组报告。失访时可分别让缺测者全部通过和全部不通过，报告差异的可能区间。若结论依赖无法确认的缺测假设，保留未知。

## 4. 复算和回放

下方 JavaScript 可在 Node.js 运行。第一段算上表，第二段构造 6 种提示条件 × 2 种首答 × 2 种终答 × 2 种终答主体 × 3 个查询截点，共 144 个情形。分别用原序、倒序和整份重复记录输入，得到 432 次比对。另检验迟报、缺失首答、终交失败、同一身份内容冲突。

示例把题目和用户固定为一个，使用固定名字作为身份。k 是一个事件首次已知的位置，倒序指读入同一批已登记的记录，不是改变其历史登记时间。covered 表示在本活动的作答窗口内，约定帮助的呈现记录已确认完整。真实记录不能从缺少日志推断覆盖完整。这里只模拟一条适用的更正链，旧键与新键都指向同一题面。判分结果用于检查作品正确性，不代表允许非本人作答进入正式成绩。

这段程序没有评估跨活动的先前接触、本人是否读懂提示、多个评分分支的冲突、真实数据库事务、客户端断电恢复或教学成效。独立检查只涉及本活动内约定帮助的先后，不能据此推断首次见题。

```js
const step = (p,hit) => hit ? 4*p/(1+3*p) : p/(4-3*p)
const forecast = (p, gain=.3, retention=.8) => .2+.6*retention*(p+(1-p)*gain)
const scored = [step(.5,true),step(.5,false),step(step(.5,false),true),step(step(.5,false),false)]
for(const p of scored) {
 const f=forecast(p)
 console.log(p,f,(1-f)**2,step((f-.2)/.6,true))
}
console.log("omit",forecast(.5,0))
for (const [gain,r] of [[.3,.8],[.75,.44]]) {
 console.log("immediate and delayed",forecast(.2,gain,1),forecast(.2,gain,r))
}
const m=.9*.8+.1, u=.1*.2+.9
console.log("unobserved help",m,u,m/(m+u))

// Node.js，模拟一名学习者的一项任务。seq 是任务内发生顺序，k 是首次登记位置。
const check = (ok,msg) => { if (!ok) throw Error(msg) }
function view(events,cutoff) {
  const seen = new Map()
  for(const row of events) {
    if(row.k>cutoff) continue
    const old=seen.get(row.id)
    if(old) check(JSON.stringify(old)===JSON.stringify(row),"相同身份内容不同")
    else seen.set(row.id,row)
  }
  const all=[...seen.values()]
  const first=seen.get("first"), end=seen.get("end")
  const rubric=seen.get("v2") ?? seen.get("v1")
  function assess(work) {
    if(!work) return "无记录"
    if(work.actor!=="user") return "非本人"
    if(all.some(e=>e.kind==="shown" && e.seq<work.seq)) return "有辅助"
    return seen.has("covered") ? "独立" : "未知"
  }
  const grade=w=>rubric && w ? w.answer===rubric.key : null
  return [grade(end),assess(end),grade(first),assess(first),seen.has("lesson")]
}
function record(mode,x,y,actor) {
  const rows=[
    {id:"first",k:2,seq:2,actor:"user",answer:x},
    {id:"end",k:4,seq:4,actor,answer:y},
    {id:"v1",k:6,key:40},
    {id:"lesson",k:7,kind:"shown",seq:7},
    {id:"v2",k:8,key:60}
  ]
  if(mode!=="unknown") rows.push({id:"covered",k:5})
  if(mode==="request") rows.push({id:"ask",kind:"request",k:1,seq:1})
  const seq={before:1,between:3,after:5}[mode]
  if(seq) rows.push({id:"hint",kind:"shown",seq,k:seq})
  return rows
}
const cases = [
  ["before","有辅助","有辅助"],["between","独立","有辅助"],
  ["after","独立","独立"],["none","独立","独立"],
  ["request","独立","独立"],["unknown","未知","未知"]
]
let runs=0
for(const [mode,first,end] of cases) for(const x of [40,60]) for(const y of [40,60])
for(const actor of ["user","agent"]) for(const k of [6,7,8]) {
  const history=record(mode,x,y,actor)
  const key=k===8?60:40
  const expected=[y===key,actor==="agent"?"非本人":end,x===key,first,k>=7]
  for(const rows of [history,[...history].reverse(),history.concat(history)]) {
    check(JSON.stringify(view(rows,k))===JSON.stringify(expected),"回放结果不符")
    runs++
  }
}
console.log("回放检查",runs)
// 迟报例。已看到提示但尚未入库，直到 k=9 才补齐展示与时序覆盖。
const late=record("between",40,60,"user")
for(const event of late) if(["hint","covered"].includes(event.id)) event.k=9
check(view(late,8)[1]==="未知","缺记录先保留未知")
check(view(late,9)[1]==="有辅助" && view(late,9)[3]==="独立","迟报只更新受影响阶段")
const single=record("between",40,60,"user")
  .filter(e=>e.id!=="first")
check(view(single,8)[3]==="无记录","不得反推首答")
const withoutFinal=record("between",40,60,"user").filter(e=>e.id!=="end" && e.id!=="lesson")
check(view(withoutFinal,8)[0]===null && view(withoutFinal,8)[3]==="独立","无最终提交仍保留首答")
const canonical=record("between",40,60,"user")
let conflict=false
try { view([...canonical,{...canonical[0],answer:60}],8) }
catch(error) { if(error.message!=="相同身份内容不同") throw error; conflict=true }
check(conflict,"冲突不能静默吞掉")
```
