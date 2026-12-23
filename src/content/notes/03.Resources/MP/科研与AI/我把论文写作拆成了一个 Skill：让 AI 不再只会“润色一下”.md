---
mp_status: published
mp_publish_date: 2026-06-13
site_publish: true
---
很多人第一次用 AI 写论文，都会经历一个小小的幻灭。

你把一段 Results 丢进去，说“帮我润色一下”。它很快返回一段更顺、更完整、更像英文论文的文字。第一眼确实舒服。问题是，多读两遍就开始不对劲：

- 它可能把保守的结果写成过强的结论。
- 它可能把没有数字支撑的地方说得很肯定。
- 它可能把“相关性”写成“因果关系”。
- 它可能让句子更漂亮，但没有让论证更可靠。
- 它可能完全不知道 reviewer 会在哪些地方停下来怀疑。

这也是我后来做 `scientific-paper-writing` 这个 skill 的原因。

我不太想要一个只会把句子磨光的写作助手。更需要的是一个懂论文写作流程的 agent：它知道什么时候该先问目标期刊，什么时候该检查 over-claim，什么时候该把段落拆回 main message，什么时候该提醒我“这里缺数字，别硬写”。

![image.png](https://picbed.guoyingwei.top/2026/06/20260612212135657.png)

---

## 论文写作的问题，往往不是“英文不够好”

很多论文写不顺，不一定是英文差。更常见的问题是：写的时候没有想清楚，这一段到底是写给谁看的。

科研论文不是散文，也不是工作总结。它的读者其实很具体：

- editor 想知道这篇稿子值不值得送审；
- reviewer 想知道 claim 是否被 data 支撑；
- method expert 想知道参数和流程能不能复现；
- domain expert 想知道你有没有理解这个领域的关键问题；
- generalist 想知道这项研究为什么重要。

所以论文写作不只是“把话写高级”。更实际的目标，是降低这些人的认知成本。

`scientific-paper-writing` 的第一条原则就是：

> 所有写作选择，都服务于让 reviewer 在最短时间内抓到核心贡献。

这和普通的润色 prompt 不太一样。

普通 prompt 常常默认目标是“让文字更流畅”。但科研写作里，流畅只是底线。更麻烦的是：每个 claim 有没有证据，每个数字能不能追溯，每个章节有没有承担正确的任务，每个结论有没有越界。

---

## 这个 skill 不是一个 prompt，而是一套写作系统

`scientific-paper-writing` 是一个面向生命科学和组学论文的写作 meta skill。

它覆盖的不是某一个场景，而是论文从想法到投稿的完整流程：

- 选题和研究方向梳理；
- title、abstract、introduction、methods、results、discussion；
- figure caption 和 table legend；
- citation management；
- cover letter；
- rebuttal；
- 投稿前 self-review；
- 中英翻译和风格润色。

它特别适合生命科学、动物基因组学、群体遗传学、驯化、适应、选择信号、渗入、景观基因组学、结构变异、泛基因组、imputation panel 和多组学整合这类论文。

但它不是把这些方向各写一套固定模板。

我更想让它做的是另一件事：把顶刊论文里反复出现、确实有效的写作判断提炼成元规则。它不应该替你套某篇论文的句子，而是帮你判断：

- 这一节的 main message 是什么？
- 这个 claim 是否需要数字？
- 这个句子是不是 over-claim？
- Results 和 Discussion 有没有脱节？
- reviewer 会不会觉得方法参数不完整？
- abstract 里的数字是否和 results、figure caption 保持一致？

这就是我理解的 meta skill：少背句子，多保留判断方式。

![image.png](https://picbed.guoyingwei.top/2026/06/20260612212854457.png)

---

## 我最想省掉的，是每次重新解释需求

我不希望每次用 AI 写论文都重新写一大段 prompt。比如这种：

“请你扮演一个 Nature 级别的生命科学论文写作专家，熟悉群体遗传学、基因组学、审稿人心理、论文结构……”

这种 prompt 写一次还行。天天写就很烦，而且不稳定。

所以这个 skill 里面内置了一个任务路由机制。说白了，就是让 agent 先判断“我现在到底在处理哪类论文写作问题”。

当我说：

```text
帮我改一下这个 Results
```

它会进入 Results 写作规则。

当我说：

```text
帮我写 rebuttal
```

它会进入审稿回复规则。

当我说：

```text
这个 Discussion 会不会 over-claim？
```

它会加载 over-claim 检查。

当我只是丢一段文字，说：

```text
帮我看看这段写得怎么样
```

它默认会按 style polish 和论文写作宪法来检查，而不是泛泛地把句子改得更“高级”。

这样我就不用每次重新解释自己要什么。更重要的是，agent 不会把所有写作任务都当成“润色”。

---

## 写论文前，先做 Frame

这个 skill 里我最喜欢的一条规则，是写作四步法：

1. Frame
2. Outline
3. Draft
4. Self-review

里面最容易被跳过的，是第一步：Frame。

在写第一个字之前，先回答三个问题：

- 这一节的 main message 是什么？
- 这一节服务于 reader 的什么判断？
- 这一节的边界在哪里？

比如 Introduction 不是用来“介绍很多背景”的。它要让 reviewer 判断：这个研究值不值得读。

Methods 也不是把做过的事一股脑写上去。它要让 reviewer 判断：这个研究能不能复现，方法可不可信。

Results 不是结果清单。它要回答的是：data 是否支撑 claim。

Discussion 更不是最后“升华一下”。它要解释这个研究有没有 broader impact，也要诚实处理局限性。

这一步看起来慢，其实很省时间。

很多论文段落反复改不好，不是句子问题，而是一开始就不知道这段到底要完成什么任务。

![image.png](https://picbed.guoyingwei.top/2026/06/20260612213046422.png)

可以看实际使用过程中的例子：

![image.png](https://picbed.guoyingwei.top/2026/06/20260612211713770.png)


---

## 修改论文时，不要从词汇开始

很多人改论文，第一反应是改词：

把 important 换成 critical，把 show 换成 reveal，把 use 换成 utilize。

但这事经常很低效。

`scientific-paper-writing` 里有一个“三层修改法”：

| 修改层级 | 先看什么 | 典型问题 |
| --- | --- | --- |
| 第 1 层：论证逻辑 | 段落顺序、main message、证据链 | 这段到底在证明什么？有没有重复？有没有跳跃？ |
| 第 2 层：句子结构 | 长句、主被动、信息顺序 | 句子是否太长？主语是否清楚？重点是否埋在后面？ |
| 第 3 层：词汇和排版 | 术语、数字、标点、AI 痕迹 | P 值格式是否一致？缩写是否统一？有没有模板腔？ |

顺序最好不要反。

如果一上来就润色词汇，很可能你精修了半小时的句子，最后在逻辑层面被整段删掉。这个亏我吃过。

所以这个 skill 会优先检查结构和证据，再处理句子，最后才处理词汇。

这也是它和普通英文润色工具最大的区别之一。

下面我们来看一些我实际使用过程中的案例：

---

![image.png](https://picbed.guoyingwei.top/2026/06/20260612211551140.png)

---

## Reviewer 不是从头读到尾的

这个 skill 里还有一个很重要的模块：reviewer psychology。

它有一个很现实的假设：reviewer 不会像作者一样，从 Introduction 第一句读到最后一句。

一个更真实的阅读路径可能是：

1. 先看 title、abstract、Figure 1、conclusion 段；
2. 再跳读所有 figures 和 captions；
3. 再看 methods 的关键参数；
4. 然后才进入 results 和 discussion；
5. 最后抽查 introduction 和 supplementary。

这意味着，论文不能只按作者自己的工作顺序来写。

你必须考虑 reviewer 的阅读路径。

例如：

- title 不能 over-claim，也不能平到没有记忆点；
- abstract 第一段不能从空泛大背景开始；
- abstract 最后一句不能把相关性写成因果；
- Figure 1 要让人 5 秒内知道这篇文章在做什么；
- methods 的软件版本、阈值、多重检验校正不能省；
- discussion 里每一个扩展性解释，都要能回到 results 的证据。

普通 AI 很容易把这些东西写得“像论文”。但 reviewer 要看的不是像不像，而是能不能信。

![image.png](https://picbed.guoyingwei.top/2026/06/20260612213347261.png)


---

## 最怕 AI 顺手帮你“补齐”

科研写作里，AI 最危险的地方不是语法错误，而是它太会补全。

它会补一个看起来合理的数字。

它会补一个看起来熟悉的引用。

它会补一个看起来更漂亮的因果结论。

这些东西在论文里都很危险。

所以 `scientific-paper-writing` 有几条硬规则：

- 用户没给数字，就用 `[X.XX%]`、`[n = XX]`、`[P < X.XX]` 这类 placeholder；
- 不确定引用，就标 `[CITATION NEEDED]`；
- 每个 claim 后面要有数字、效应量、引用或明确证据；
- 只有相关性证据时，不能写成 causal；
- Methods 和 Results 默认用过去时；
- Figure caption 默认用现在时；
- 软件首次出现要给版本号；
- 物种学名、基因名、P 值、单位和缩写要按规范写。

这些规则听起来细碎，但 reviewer 最容易抓的往往就是这些地方。

很多论文不是输在“没有故事”，而是输在小地方不断让 reviewer 失去信任。

---

## 它更像一个写作搭子

我对这个 skill 的定位不是“让 AI 替我写论文”。

更准确地说，它像一个在旁边盯着我的写作搭子：

- 我想写得太满时，它提醒我保守一点；
- 我想跳过方法细节时，它提醒我补版本号和参数；
- 我想把结果写漂亮时，它提醒我数字要一致；
- 我想润色句子时，它先问我段落逻辑有没有问题；
- 我想回 reviewer 时，它提醒我先判断批评是否成立，而不是急着反驳。

它的价值不是让文字“更像 AI 写的论文”。它要做的，是让 AI 更像一个懂论文写作规矩的研究助理。

尤其是生命科学和组学论文，很多问题并不在语言本身，而在证据链、方法透明度、claim 边界和 reviewer cognition。

这些东西只靠一句“帮我润色一下”，很难稳定触发。

而这个skill则会帮你一直记住一些基本原则：

![image.png](https://picbed.guoyingwei.top/2026/06/20260612213511678.png)



---

## 和普通写作 prompt 比，它差在哪、强在哪？

简单对比一下：

| 对比对象       | 普通 prompt  | scientific-paper-writing                |
| ---------- | ---------- | --------------------------------------- |
| 工作方式       | 一次性生成或润色   | 先识别任务，再加载对应规则                           |
| 核心目标       | 让文字更顺      | 降低 reviewer 的认知成本                       |
| 证据检查       | 不稳定，常被忽略   | 每个 claim 都要追问数字、引用或证据                   |
| Over-claim | 容易把话写满     | 默认保守表达，区分 claim、inference 和 speculation |
| 修改顺序       | 常从词汇开始     | 先逻辑，再句子，最后词汇                            |
| 适配领域       | 泛学术写作      | 生命科学、组学、群体遗传学等场景更强                      |
| 安全边界       | 容易补全不存在的信息 | 不编数字、不编引用，用 placeholder 标出              |

这也是为什么我更愿意把它做成一个 skill，而不是一条很长的 prompt。

长 prompt 适合临时任务。

Skill 更适合反复使用的工作流。

---

## 一个典型使用方式

比如我可以这样让 agent 工作：

```text
使用 scientific-paper-writing 修改这段群体基因组学论文的 Results。
重点检查 claim 是否有数字支撑，不要 over-claim。
```

也可以这样：

```text
请根据这些结果写一段保守的 Discussion。
如果缺少数字或引用，请用 placeholder 标出来，不要编。
```

或者：

```text
请用 scientific-paper-writing 帮我回复 reviewer comment 2。
先判断 reviewer 的批评是否成立，再决定是修改论文还是解释原因。
```

我最常用的其实不是让它“从零写”，而是让它参与修改和自查。

论文最费劲的地方，往往不是生成第一版，而是把第一版改到 reviewer 找不到明显漏洞。

---

## 它是怎么来的？

这个 skill 最早不是一个通用学术写作工具，而是从我自己的领域需求里长出来的。

第一版叫 `animal-popgen-paper-writing`，主要面向动物群体基因组学论文。后来我发现，很多规则并不只属于牛、羊、猪、鸡这些物种，也不只属于群体遗传学。它们其实是生命科学组学论文共通的问题：

- claim 如何落在数据上；
- methods 如何保证可复现；
- discussion 如何保守解释；
- reviewer 如何快速判断可信度；
- figures、caption 和正文如何互相支撑。

所以它后来扩展成 `life-sci-paper-writing`，再变成现在的 `scientific-paper-writing`。

在这个过程中，我也参考和吸收了一些公开 skill 或学术写作资源的优点，例如：

- `Yuan1z0825/nature-skills` 中 rebuttal 的 comment ID 和 action tag 思路；
- `Imbad0202/academic-research-skills` 中审稿意见解码和 self-check 的思路；
- `Galaxy-Dawn/claude-scholar` 中一句话论证和 claim audit 的思路；
- 一些顶尖机构写作资源中关于 Discussion 立场、不确定性表达和去 AI 味的经验。

但它的核心目标没有变：服务生命科学论文写作，而不是做一个泛泛的 academic writing prompt collection。

![image.png](https://picbed.guoyingwei.top/2026/06/20260612213755609.png)


---

## 如果你也想试试

这个 skill 已经整理在 GitHub 仓库里：

```text
https://github.com/guoyingwei6/scientific-research-skills
```

其中 `scientific-paper-writing` 目录就是这个论文写作 skill。

如果你的 agent 支持本地 skills，可以把这个目录复制到本地 skills 目录里。核心入口文件是：

```text
scientific-paper-writing/SKILL.md
```

如果你用的是 Claude Desktop，也可以把这个仓库或单个 skill 目录作为 Project Knowledge，让它在论文写作任务中调用。

不过我更建议的用法不是“让 AI 直接写完整论文”，而是从小任务开始：

- 改一段 Results；
- 检查一个 Discussion 是否 over-claim；
- 帮你拆一个 Introduction outline；
- 检查 abstract 里的数字是否和 results 一致；
- 帮你写 rebuttal 的第一版 response；
- 投稿前做一次 self-review。

这样更容易感受到它和普通润色 prompt 的区别。

---

## 最后

我现在越来越觉得，科研场景里的 AI skill，不能只停留在“多写几句提示词”。

更值得做的，是把一个领域里反复出现的判断，沉淀成可复用的工作流。

论文写作也是这样。

好的 AI 写作助手，不该只负责把论文写得更花。它至少应该能在关键位置停下来问：

> 这个 claim 有证据吗？
> 这个数字能追溯吗？
> 这个方法能复现吗？
> 这个结论是不是说过头了？
> reviewer 会在哪里不信？

如果一个 agent 能稳定地问出这些问题，它就比普通文本生成器有用多了。

至于算不算科研协作者，可以先不急着下定义。但我会愿意继续把它放进真实写作流程里用。

---
