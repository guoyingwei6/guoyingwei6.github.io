---
mp_status: published
created: 2026-12-09
site_publish: true
---

之前我写过一篇笔记，介绍怎么用Obsidian、Agent内置记忆和Cloudflare Second Brain搭三层记忆系统。**但跑了几个月之后，我已经把自建的Second Brain整项删掉了。**

麻烦出在长周期项目的体积上。我Agent侧边栏里挂着9个不同方向的项目目录——有几个具体分析方向，也有生信流程库和基金、工具仓库。随便哪个项目跑过两三个月，目录里就会攒下十几篇文献PDF、合作者发来的Word初稿和几十个脚本，外加几百条跟Codex、Antigravity来回讨论的记录。很多时候我要找的是一句带上下文的依据，比如两个月前做质控分群时按哪个指标剔除了边缘样本，或者上下游几个子项目里最后定稿的样本数和位点数能不能对上。

大家搭Agent记忆时，习惯把项目根目录的 `memory.md` 越写越长，或者自己折腾一套向量库。我两条路都试过。把 `memory.md` 写长会迅速吃光上下文，写短又会丢掉推导过程。在本地直接跑 `rg` 很容易翻出 `work/` 目录里早就被废弃的脚本，让本地Agent硬拆十几兆的测序结题报告PDF又会瞬间把上下文窗口塞满。至于自己部署维护向量库，过几个月就变成了专门花精力伺候这堆组件。

后来看到Gemini Notebook的多源检索能力，我干脆把整套方案换轻了。**现在只把精炼结论和核心规则留在Obsidian，全量文献、阶段产出和Codex/Antigravity双端历史对话全部托管给Gemini Notebook，当只读的云端长上下文仓库用**。不用自己管向量库，只靠一条同步脚本和MCP，在终端里就能直接查这9个项目、27个分类笔记本里的东西。

---

## 一、为什么淘汰自建RAG，选定 jacob-bd/gemini-notebook-mcp-cli

自建向量库要盯切片策略和索引重建，跨设备鉴权也麻烦，几周没打理召回质量就往下掉。我现在把多格式解析（PDF、Word、PPTX、纯文本）和带原文出处的检索直接交给现成产品，本地只留同步脚本和MCP接口，省心很多。

GitHub上叫 `notebooklm-mcp` 的开源项目有好几个，动手前我拉出主流方案做了横向对比：

| 仓库名称 | 维护状态与热度 | 底层实现方式 | 实际体验与取舍 |
|---|---|---|---|
| `jacob-bd/gemini-notebook-mcp-cli` | 6.4k+ Stars，持续更新（实测`v0.16.2`） | 首次登录提取Cookie与CSRF Token，日常直接调HTTP/RPC接口 | 响应快，日常调用无需拉起浏览器；同时提供`nlm`命令行、55个MCP工具和配套Skill |
| `PleasePrompto/notebooklm-mcp` | 3.4k+ Stars，2026年9月已归档停更 | 基于Patchright启动完整Chrome操作DOM | 仓库已停更，每次问答都要驱动无头浏览器，速度和稳定性都不够用 |
| `roomi-fields/notebooklm-mcp` | 200+ Stars，维护中 | 浏览器自动化加本地REST封装 | 侧重问答和Studio生成，对直接读取来源原文、管理Collection合集的支持不如前者完整 |
| Google官方NotebookLM API | 企业预览版 | Google Cloud Discovery Engine | 只对Google Cloud企业客户开放受限接口，不支持个人Google账号直接调用 |

`jacob-bd/gemini-notebook-mcp-cli`（PyPI包名是 `notebooklm-mcp-cli`）省掉了每次问答都拉起无头浏览器的开销。首次登录打开Chrome提取凭据后，不管是查列表、传文件还是读原文、跨本问答，后面全走底层RPC请求，并自带“CSRF刷新 → Token重载 → 静默续期”三层恢复机制。

我本机的安装和初始化一共四步：

```bash
# 1. 用uv安装命令行nlm和MCP服务notebooklm-mcp
uv tool install notebooklm-mcp-cli

# 2. 打开浏览器登录Google账号，并将凭据加密存入macOS系统钥匙串
nlm login --storage protected

# 3. 检查登录状态与当前账号配额窗口
nlm login --check
nlm usage

# 4. 把MCP服务接入本机已安装的Agent
nlm setup add codex
nlm setup add claude-code
nlm setup add claude-desktop --profile regular
nlm setup add cursor
```

配的时候有两个地方容易踩坑。加上 `--storage protected` 后，Cookie和CSRF Token会加密存进macOS的Keychain，不会以明文躺在硬盘上。如果浏览器里同时登着几个Google账号、第一次不小心登错了，直接跑一句 `nlm login --clear --force --storage protected` 清掉缓存重登就行。

工具自带的 `nlm-skill` 也很有用，里面写死了55个MCP工具的防呆边界，比如严禁Agent调用交互式的 `nlm chat start` 卡死进程，删任何资源前都要二次确认。我把它统一收进公共技能库里，再软链接给Codex和Antigravity共用，改一处两边一起生效。

---

## 二、9个项目怎么装才不乱：1个合集拆成3个分类笔记本

我Agent侧边栏里挂着**9个不同方向的项目目录**，涵盖分析方向和流程库，还有基金和工具仓库。要是把一个项目的PDF、脚本和对话全塞进同一本笔记本，或者每开一次对话就新建一本，撑不过两周就会彻底乱掉。

Gemini Notebook的顶层容器叫Collection（合集），合集里面装Notebook（笔记本），笔记本里面装Source（来源文件）。我给每个项目固定了**“1个同名合集 + 3个分类笔记本”**的模板，9个项目一共对应**27个分类笔记本**。脱敏后的结构用群体结构、填充面板和GWAS项目举例如下：

```text
[Collection 合集] <项目名>（例如：全基因组关联分析 / tag: gwas）
 ├── [Notebook] <项目名> - 01-知识库与文献（短别名：gwas-kb）
 ├── [Notebook] <项目名> - 02-Agent产出与图表（短别名：gwas-out）
 └── [Notebook] <项目名> - 03-对话备份（短别名：gwas-conv）
```

截至目前，我的本地同步状态表里一共追踪着**3,599条Source**，包括**108份知识库材料（`-kb`）**、**2,882个产出与脚本文件（`-out`）**，以及**609条双端历史对话（`-conv`）**。能把近三千个产出塞进27个笔记本而不撞单本300条Source的上限，靠的是下面三条分流规则：

- `01-知识库与文献（-kb）` 只放输入端原始材料，比如项目规则与记忆、文献，加上结题报告PDF和论文初稿这类大体积文稿都在这里。
- `02-Agent产出与图表（-out）` 放定稿报告、汇报PPTX和主图。对于 `.tsv` 统计表、`.py`/`.R`/`.sh` 脚本和 `.html` 看板这些不在NotebookLM原生43种白名单后缀里的文件，同步脚本会按子目录打包汇编成带完整路径和代码块的Markdown再上传。像 `.tmp`、`work/` 和中间缓存图片这些杂文件，直接在过滤规则里跳过去。
- `03-对话备份（-conv）` 专门防过程推理丢失。它会同时扫Codex的本地会话记录和Antigravity的会话日志，跳过子代理和权限审查碎片，只抽主会话里的提问和回复并生成总目录。**我让脚本把所有对话全部存成Source，绕开右侧面板的普通Note，因为只有存成Source才会被检索引擎索引。**超过20条对话的项目按时间分卷打包，既保住完整上下文，又不会把300条Source槽位占满。

---

## 三、把入库和出库做成无感闭环，顺手补上两个实测补丁

如果每次跑完分析还要手动传文件，或者每次提问都要翻UUID，这套方案撑不过一周。我在本地写了一个750多行的Python增量同步脚本，软链接成全局命令 `~/.local/bin/nlm-sync`，状态保存在 `~/.notebooklm-mcp-cli/project_sync_state.json`。

`nlm-sync` 每次运行只比对本地文件修改时间和双端会话更新时间。没有变动的文件和对话在本地直接跳过，全量扫完9个项目不到1秒，不发任何网络请求。遇到修改或追问，`nlm-sync` 会先删掉Notebook里的旧版本再重传最新版，也能从配置文件和置顶状态里自动发现新项目。

入库配了三层触发：重要交付收尾自动同步、每晚23:00 macOS `launchd` 零Token定时兜底，以及手动口令触发。实际跑起来我很快踩到一个体验坑。刚做完一份几十页的报告或几十个脚本，在对话结束时让Agent等 `nlm-sync` 传完，回复直接卡住十几秒甚至更久，特别打断节奏。

我在全局规则里补了一条硬规矩，**必须先完整交付研究结果和文件链接，再把 `nlm-sync --cwd "$PWD"` 放到后台非阻塞跑**。就算网络临时抖动，晚上23:00的定时任务也会自动兜底补齐，不会再因为上传卡住回复。

出库这边怎么让Codex或Antigravity不用我点名就主动去查？主要配了三件事：

- 我把每个项目的短别名（比如 `pop-kb`、`pop-out`、`pop-conv` 这一组）直接写进了对应项目的 `AGENTS.md`。Agent一进目录就知道该查哪几个本子，省掉了先调 `notebook_list` 翻长串UUID的步骤。
- 顺手在MCP配置里加上了 `NOTEBOOKLM_ENABLE_NATIVE_SOURCE_SEARCH="1"`，把默认关闭的 `source_search` 打开。平时用 `notebook_query` 让云端模型综合归纳通常要等10–20秒还消耗问答额度，开启 `source_search` 后找具体数字或原文切片只要**2–3秒**，直接返回原文段落，**而且不消耗问答生成配额**。
- 再加三条自动检索路由。只要本地 `memory.md` 找不到细节，查背景文献、测序报告或稿件原文自动走 `<slug>-kb`，不让Agent在本地用Python硬拆大PDF挤爆上下文。遇到“当时为什么剔除”“按上次定的标准”这类回溯词，直接调 `cross_notebook_query(tags="<slug>")` 联查对话和产出。写稿需要核对多个关联项目的共享数字时，就跨相关项目的 `-out` 库联查。

---

## 四、跑了一个月后的真实手感：两招高频在用，一条直接放弃

跑了一个多月，有些用法每天都离不开，也有一条原本打算用上的功能我直接砍掉了。

用得最多的是单项目三库联查。以前想查几个月前做PCA分群时为什么踢掉几个边缘样本、依据的是哪个批次指标，得翻遍目录里的中间日志。现在直接问Agent一句“把当时剔除那批边缘样本的依据和批次指标调出来”，它在后台跑一行 `cross_notebook_query(tags="pop")` 扫完知识库、产出库和对话库，几秒内只把带具体日期和出处的两三百字交回来。当前上下文干干净净，也不会被 `work/` 里的废稿带偏。

另一个高频场景是跨合集口径对齐。我手头的群体结构、填充面板和关联分析课题存在上下游传递关系，不同月份在不同目录里统计的样本总数、分组数量或过滤后SNP数量经常出现微调。写论文或基金本子前，我直接用一句命令让Agent交叉核对最新口径：

```bash
nlm cross query "对比群体结构、基因型填充、关联分析三个项目中最新定稿的样本总数、分组数量、参考基因组版本及过滤后SNP数量，检查口径是否一致" --notebooks "pop-out,imp-out,gwas-out"
```

加上用 `source_search` 秒查几十页测序结题报告和学位论文原文，偶尔需要汇总几篇文献的参数时调一次 `data_table`，这几项基本包办了我90%的跨文档检索。

原本我还想过用 `nlm slides create` 让NotebookLM一键导出PPTX初稿，自己再微调，实际用下来我直接放弃了这个步骤。Notebook Studio生成的PPT版式偏固定，字体、字号和科研图表排布都要大改，拿回来重新按微软雅黑、Times New Roman和演讲者备注规范去洗一遍，反而不如让本地Agent从头排来得快。现在我把分工彻底拆开，先让本地Agent调 `source_search` 和 `cross_notebook_query` 从Notebook里把准确数字和图表路径拉齐，再直接按本地PPT规范生成原生可编辑的 `.pptx`。找准事实交给Notebook，排版作图留给本地Agent，各自干最拿手的那一段。

---

## 五、实测边界与账户额度避坑

这套流程用起来很顺手，但在稳定跑了几个月后，有四条实测踩出来的边界必须写在前面：

1. 账号档位额度差异很大。**免费账号的额度非常紧，只够浅尝和跑一两个小本子，拿来挂多项目很快见底。Pro账号平时算够用，但连续几天高强度跑多库问答或生成内容还是会顶到窗口上限。Ultra账号的配额才真正宽裕。**为了不做到一半突然断流，我现在每次调用耗额度的问答、研究或生成操作之前和之后，都强制跑一次 `nlm usage`（或 `usage_get`）核对 `rolling` 和 `weekly` 余量，平时查具体数值尽量走不耗额度的 `source_search`。
2. `notebooklm-mcp-cli` 走的是非官方内部RPC接口，只适合个人科研辅助。虽然它自带三层自动续期，隔几周Google主会话彻底过期时还是得在终端跑一次 `nlm login` 重新提取Cookie，遇到异常可以先跑 `nlm doctor` 排查。
3. Gemini Notebook用来承接跨海量PDF和几百条历史对话的溯源检索，代替不了HPC服务器上的实际生信计算，也代替不了Obsidian里给人审阅的最终事实源。从Notebook里找回来的重要阈值和口径核验完，我依然会落回项目 `memory.md` 和Obsidian笔记里。
4. 不管是命令行还是MCP，删除笔记本、来源或合集都不可逆，必须在规则里写死“先列清单、经人工确认后再执行”。未发表课题的敏感数据也只同步到自己受保护的Google账号下，不混用公共测试号。

把精炼结论留在Obsidian，把全量文献、产出和609条双端对话交给Gemini Notebook只读托管，这套分层方式确实帮我省掉了反复翻 `work/` 废脚本的麻烦，也不用再自己维护向量库。

![暮色下的九又四分之三](https://picbed.guoyingwei.top/2026/12/mp-header-banner.gif)
