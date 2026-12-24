---
mp_status: published
mp_publish_date: 2026-07-18
site_publish: true
---

日常科研里，文献管理几乎绕不开 Zotero。它本身已经足够好用，真正让它变成“科研工作台”的，是各种插件。

我这几年用 Zotero 的感受是：插件不要一上来装一堆。先把同步、备份、插件管理这些基础设施搭好，再去改善阅读体验，最后再考虑 AI 总结、AI 问答和 MCP 这类高级玩法。否则很容易变成：插件装了很多，真正读文献的时候反而更乱。

这篇就按我自己的使用顺序，整理一下目前常用、值得关注的 Zotero 插件。不全是 AI 插件，也不追求“大而全”，重点是它们分别解决什么问题、适合什么场景。

## 基础设施

### Add-on Market for Zotero——插件商店

Add-on Market 给 Zotero 增加了一个插件市场。以前安装插件，基本都要去 GitHub 找仓库、下载 `.xpi` 文件，再回到 Zotero 里手动安装。这个流程对熟悉 GitHub 的人还好，对刚开始折腾 Zotero 插件的人就不太友好。

装上 Add-on Market 之后，可以直接在 Zotero 里浏览、搜索、安装插件，也能看到插件简介、版本号、更新时间和本地安装状态。对新手来说，最大的好处是少走很多弯路，不用记一堆 GitHub 仓库地址。

它还支持切换数据源，比如社区维护的 [zotero-chinese/zotero-plugins](https://github.com/zotero-chinese/zotero-plugins) 和 [syt2/zotero-addons-scraper](https://github.com/syt2/zotero-addons-scraper)。有些插件在一个源里找不到，可以换另一个源试试。

使用方法很简单：安装后点击工具栏上的插件市场图标，或者从 `Tools` → `Add-on Market` 打开。

![](https://picbed.guoyingwei.top/2026/07/20260718204542698.png)

安装与说明：[GitHub](https://github.com/syt2/zotero-addons)

### Nutstore——多设备同步

如果你在多台设备上用 Zotero，附件同步是迟早会遇到的问题。Zotero 官方同步很好，但免费额度有限；国内用户用 WebDAV，同步体验又经常受网络和配置影响。坚果云这个插件，主要就是把 Zotero 附件同步这件事做得更省心。

过去用坚果云同步 Zotero 附件，需要自己去找 WebDAV 地址、用户名、应用密码，再填进 Zotero。步骤不复杂，但新手很容易填错。安装 Nutstore 插件后，在插件设置里登录坚果云账号，按提示跳转回来，Zotero 的 WebDAV 信息会自动配置好。

我更看重的是它降低了配置门槛。对于“家里电脑 + 单位电脑 + 平板”这种常见组合，只要同步稳定，很多麻烦就少了一半。

适合这几类情况：

- 多台电脑之间同步 PDF 附件
- 不想购买 Zotero 官方大容量同步
- 国内网络环境下希望 WebDAV 更省心
- 不想手动维护一堆同步参数

![](https://picbed.guoyingwei.top/2026/07/20260718195212910.png)

![](https://picbed.guoyingwei.top/2026/07/20260718195132766.png)

安装与说明：[GitHub](https://github.com/nutstore/zotero-plugin-nutstore)

### 蒲公英（Tara）——Zotero 设置备份

坚果云解决的是附件同步，但它不会帮你备份 Zotero 的插件、设置、CSL 样式、转换器这些东西。换电脑或者重装系统时，最麻烦的往往不是文献丢了，而是插件和配置要重新装一遍。

Tara 就是为这个场景准备的。它可以把 Zotero 的常用配置打包备份成一个条目，之后在另一台设备上恢复。它的名字来自蒲公英，含义也很直观：把当前配置“带走”，到另一台机器上再“种”回来。

它主要备份这些内容：

- Zotero 偏好设置，包括已安装插件列表
- 已安装插件
- CSL 引文样式
- 转换器（Translators）
- Locate 信息

但有两类东西还是要自己注意：一是具体的本地文件路径，因为不同设备路径不一样；二是 Zotero 同步账号信息，这部分不会一起备份。

我一般把 Tara 当成“换电脑保险”。平时不一定天天用，但一旦重装系统，它能省很多时间。

![](https://picbed.guoyingwei.top/2026/07/20260718202246920.png)

安装与说明：[GitHub](https://github.com/l0o0/tara)

## 阅读体验

### Ethereal Style——界面美化的瑞士军刀

Ethereal Style 是一个界面增强插件。说它是“美化”其实有点窄，它更重要的作用是把阅读时常看的信息，放到 Zotero 主界面里。

比如文献列表里可以显示阅读状态、阅读进度、批注分布、期刊标签和评分。这样文献多起来以后，不用每篇都点开，也能大概知道哪些读过、哪些重点标注过、哪些来自比较重要的期刊。

下图里 `Progress` 一列用色块显示 PDF 阅读或批注分布，`Publication Tags` 里能看到 `SCI Q1`、中科院分区等信息。右侧条目面板里的 `IF 50.5`、`SCI Q1` 和中科院分区标签，也是 Ethereal Style 带来的信息展示。

![](https://picbed.guoyingwei.top/2026/07/20260718204952607.png)

它还有一个我很常用的功能：批注颜色管理。可以把不同颜色命名为「重点」「难点」「写作」「知识」「方法」「其他」。这样读完之后再回看，不用重新读完整篇文章，只看批注颜色就能知道这段当时为什么被标出来。

![](https://picbed.guoyingwei.top/2026/07/20260718212129951.png)

除此之外，它还支持视图分组、嵌套标签、快速过滤、关系图谱等功能。我的建议是：不要一开始就把所有列都打开。先保留自己真的会看的几列，比如阅读进度、期刊标签、评分。界面插件装得太满，反而会让 Zotero 变得很吵。

安装与说明：[GitHub](https://github.com/MuiseDestiny/zotero-style)

### Bionic for Zotero——通过视觉引导更快阅读

Bionic for Zotero 把 Bionic Reading 引入 Zotero PDF 阅读器。开启后，PDF 正文里每个英文单词的前半部分会被加粗，让眼睛更快抓住词干和句子结构。

Bionic Reading 的思路很简单：阅读英文时，眼睛并不是逐字平滑扫过去，而是在单词之间不断停顿和跳跃。加粗前缀相当于给眼睛提供视觉锚点，让大脑更快识别单词，再补全后半部分。效果类似这样：

> **A**s **sho**wn **i**n **th**is **sent**ence, **t**he **bol**ded **init**ial **lett**ers **o**f **ea**ch **wo**rd **a**re **us**ed **t**o **gui**de **t**he **read**er's **ey**es **thro**ugh **t**he **te**xt.

这个插件的效果因人而异。有些人会觉得阅读更顺，有些人会觉得干扰原文排版。所以它不是必装，但如果你经常读长篇英文 PDF，可以试一下。觉得不适应就关掉，没必要勉强。

下面是同一篇 PDF 在开启 Bionic 前后的对比。上图为原始状态，下图可以看到英文单词前半部分被加粗了。

![](https://picbed.guoyingwei.top/2026/07/20260718200107464.png)

![](https://picbed.guoyingwei.top/2026/07/20260718200142773.png)

安装与说明：[GitHub](https://github.com/windingwind/bionic-for-zotero)

## 文献阅读

### Translate for Zotero——最好用的翻译插件

Translate for Zotero 是我认为最该优先安装的 Zotero 插件之一。读英文文献时，它解决的是一个非常具体的问题：看到不理解的句子，不用离开 Zotero，不用复制到网页翻译，选中就能看结果。

它支持 PDF、EPUB、网页、元数据、批注和笔记翻译，也支持很多翻译服务。默认可以用 Google 翻译，也能配置百度、有道、DeepL、火山、腾讯、阿里、GPT、Gemini、Claude 等服务。

最常用的几个场景：

- 选中句子后自动翻译
- 高亮或下划线时，把翻译写进批注评论
- 把原文和译文一起添加到笔记
- 用 `Ctrl+T` 快捷键触发翻译
- 翻译条目标题和摘要
- 选中单词时调用词典模式

它也支持多段落拼接翻译。比如一段文字分布在 PDF 的两行或多行里，可以按住 `Ctrl`（macOS 是 `⌘`）连续选择，再合并翻译。对论文 PDF 来说，这个功能很实用。

我喜欢它的原因不是“翻译质量有多惊艳”，而是它不打断阅读。翻译插件只要让人频繁切出去，最后就很难长期用下去。Translate for Zotero 的优势恰好在这里：它在阅读现场完成翻译。

![](https://picbed.guoyingwei.top/2026/07/20260718205704528.png)

安装与说明：[GitHub](https://github.com/windingwind/zotero-pdf-translate)

### Ethereal Reference——让文章的参考文献一目了然

读论文时，文章本身当然重要，但它后面的参考文献往往更重要。尤其是做综述、追方法来源、找领域经典工作时，一篇文章的参考文献列表就是一张入口图。

Ethereal Reference 做的事情，就是把 PDF 里的参考文献解析出来，变成可以查看、复制、导入和关联的结构化信息。它不是用来生成引用格式的，而是帮助我们在 Zotero 里顺着一篇文章继续往外追文献。

它支持从当前 PDF 解析参考文献，也可以通过 readpaper、Crossref、Semantic Scholar、arXiv 等数据源检索。解析出来的参考文献可以复制，可以编辑，也可以一键添加到 Zotero 文库里，并和当前论文建立双向关联。

几个常用操作：

- 点击刷新，解析当前 PDF 的参考文献
- 点击参考文献条目中的蓝色区域，复制参考文献信息
- 长按蓝色区域，手动编辑解析结果
- 点击 `+`，把参考文献加入 Zotero，并建立关联
- 点击 `-`，取消关联但不删除条目
- 双击“多少条参考文献”的文字，复制全部参考文献

如果你只是偶尔读单篇论文，它不是必装。但如果经常从一篇文章追到另一篇文章，或者需要整理某个方向的发展脉络，它会省很多时间。

![](https://picbed.guoyingwei.top/2026/07/20260718212756965.png)

安装与说明：[GitHub](https://github.com/MuiseDestiny/zotero-reference)

## AI 辅助

### llm-for-zotero——适合边读边问的 AI 阅读助手

llm-for-zotero 是一个嵌在 Zotero 里的 AI 阅读助手。它不是简单放一个聊天框，而是把大模型和当前 PDF、选中文本、截图、笔记、外部文件甚至整个文献库连接起来。

它最适合的用法，是边读边问。比如打开一篇论文后，可以直接问：这篇文章解决了什么问题？方法部分具体怎么做？结果是否支持结论？某张图想说明什么？如果回答里带引用，还可以点回 Zotero 中对应的原文位置，方便核对。

常用功能包括：

- 围绕当前 PDF 对话
- 解释选中的段落
- 分析论文截图或图表
- 对比多篇打开的论文
- 上传外部 PDF、DOCX、PPTX、TXT、Markdown 作为补充材料
- 把回答或完整对话保存为 Zotero 笔记或 Markdown 笔记
- 使用 Agent Mode 检索文献库、整理笔记或导入参考文献

如果只是偶尔总结一篇论文，把 PDF 丢给 ChatGPT 或 Claude 也能做。但 llm-for-zotero 的好处是它就在 Zotero 阅读现场，不需要导出 PDF，不需要来回复制段落，也不需要在浏览器和 Zotero 之间切换。

![](https://picbed.guoyingwei.top/2026/07/20260718213449341.png)

我的建议是：先用它做“辅助理解”，不要一上来就让它替你读完一切。AI 的回答很适合帮你定位问题、解释图表、梳理论文结构，但关键结论和方法细节还是要回到原文确认。

安装与说明：[GitHub](https://github.com/yilewang/llm-for-zotero)

### zotero-ai-butler——自动生成论文笔记

zotero-ai-butler，也就是 AI Butler，更偏向自动精读和自动生成论文笔记。它不像 llm-for-zotero 那样强调随时对话，而是把一篇论文拆开读，整理成结构化笔记，再保存回 Zotero 条目里。

它适合处理这种情况：文献下载了很多，但真正读过的很少。AI Butler 可以先帮你生成一版粗读笔记，把文章的背景、问题、方法、结果和结论铺开。之后要不要精读，再由你自己判断。

它支持的功能比较多：

- 自动生成论文 Markdown 笔记
- 论文精读，按背景、方法、实验、结论展开
- 多模态 PDF 处理，适合图表和复杂排版
- 一图总结，用一张图概括论文
- 思维导图，展示论文结构
- 多文献综述，对一个分类下的多篇论文综合分析
- 多轮对话精读
- 侧边栏笔记预览
- 自定义提示词模板

下面这张是 AI Butler 的效果图，可以看到它会把论文整理成结构化内容，适合快速建立第一印象。

![](https://picbed.guoyingwei.top/2026/07/20260718213934877.png)

下面这张展示的是 AI Butler 生成的论文笔记。它把论文内容整理成分节笔记，后续回看、筛选和二次精读会方便很多。

![](https://picbed.guoyingwei.top/2026/07/20260718213945707.png)

我会把 AI Butler 生成的内容当成“第一遍粗读结果”，而不是最终结论。尤其是方法细节、统计结果、图表解释这类内容，最好还是回到原文核对。

另外，AI Butler 本身不提供大模型代理服务，需要自己配置 API Key。它支持 OpenAI、Gemini、Anthropic 以及 OpenAI-compatible 服务。建议先手动选几篇论文测试效果和费用，不要一开始就开启自动扫描所有新文献。

安装与说明：[GitHub](https://github.com/steven-jianhao-li/zotero-AI-Butler)

### Garden——降低大模型配置门槛

Garden 是面向中文 Zotero 用户的综合型插件。它不是阅读插件，也不是总结插件，更像一个 Zotero AI 生态的入口：提供免费模型额度、模型市场、API 配置、Token 统计、CSL 样式下载和中文教程资源。

如果你已经在用 Translate for Zotero、Awesome GPT 或 llm-for-zotero，但不想自己手动配置 API 地址、模型名称和密钥，Garden 可以帮你省掉一部分折腾成本。

它主要能做这些事：

- 提供可用于 Zotero 插件的免费模型资源
- 把模型配置注入 Translate for Zotero、Awesome GPT、LLM for Zotero 等插件
- 支持硅基流动、DeepSeek、阿里百炼、字节、小米、MiniMax、Kimi、Google、OpenAI 等接口
- 查看 Token 用量
- 在 Zotero 里下载中文 CSL 样式
- 获取 Zotero 中文社区教程资源

下图是 Garden 的免费模型额度页面，可以看到 API 凭证和当前用量。对不熟悉 Base URL、模型名、Token 这些概念的用户来说，它的价值就在于把配置入口做得更集中。

![](https://picbed.guoyingwei.top/2026/07/20260718204733263.png)

Garden 不是必装。如果你已经有稳定的大模型 API 配置，而且每个插件都已经配置好了，就没必要再多加一层。但如果你刚开始用 Zotero AI 插件，或者想快速试不同模型，它会很方便。

安装与说明：[GitHub](https://github.com/l0o0/Garden-for-Zotero)

### Zotero MCP Plugin——让外部 AI 访问你的文献库

Zotero MCP Plugin 把 Zotero 本地文献库接入支持 MCP 的 AI 工具，比如 Claude Desktop、Cherry Studio、Cursor、Gemini CLI 等。

它和前面几个插件不太一样。llm-for-zotero、AI Butler 是把 AI 放进 Zotero；Zotero MCP 则是把 Zotero 变成外部 AI 工具可以调用的知识库。这样你在 AI 客户端里提问时，它可以直接检索 Zotero 条目、读取摘要、笔记、附件、全文和批注，而不是靠你手动复制粘贴。

它能提供的能力包括：

- 按标题、作者、年份、标签、全文等检索文献库
- 读取 PDF 全文、附件内容、摘要和 Zotero 笔记
- 搜索和分析 PDF 高亮、批注、笔记
- 浏览 Zotero 分类层级
- 查看条目元数据
- 使用 embedding 做语义搜索
- 在开启权限后创建笔记、管理标签、更新元数据

新版插件内置 MCP Server，不需要单独启动额外服务。一般流程是：安装插件，在 Zotero 设置里启用服务器，生成客户端配置，然后复制到支持 MCP 的 AI 客户端里。

下面是 README 中展示的文献检索效果：

![](https://raw.githubusercontent.com/cookjohn/zotero-mcp/main/IMG/%E6%96%87%E7%8C%AE%E6%A3%80%E7%B4%A2.png)

下面是通过 MCP 读取 PDF 全文内容的示意图：

![](https://raw.githubusercontent.com/cookjohn/zotero-mcp/main/IMG/%E5%85%A8%E6%96%87%E8%AF%BB%E5%8F%961.png)

Zotero MCP 很适合已经开始用 AI 工具辅助科研的人。它解决的不是“总结单篇论文”，而是让 AI 能基于你的真实文献库工作。写综述、找某个主题的文章、整理批注、比较多篇论文时，这种能力很有用。

但它也要谨慎使用。标题、摘要、全文、笔记、批注都有可能被作为上下文送给 AI 客户端。至于这些内容是否会离开本机，取决于你使用的 AI 客户端和模型服务。初次使用时，我建议先只开检索和读取，不要急着打开写入权限。等确认工具行为稳定，再考虑让它辅助写笔记、改标签或更新元数据。

安装与说明：[GitHub](https://github.com/cookjohn/zotero-mcp)

## 我的日常文献阅读工作流

如果把 Zotero 当成一个长期使用的科研系统，我会按这个顺序搭：先保证文献库稳定，再提高阅读效率，最后才接入 AI。

第一步是基础设施。Add-on Market 用来安装和管理插件，Nutstore 负责多设备同步 PDF 附件，Tara 负责备份插件、设置、CSL 样式和转换器。这一层看起来不酷，但最重要。文献库一旦迁移、重装或换电脑，真正费时间的往往不是某篇论文没有总结，而是整套环境要重新搭。

第二步是阅读体验。Ethereal Style 让我在文献列表里看到阅读进度、期刊标签和批注颜色；Bionic for Zotero 可以改善英文 PDF 的阅读感受；Translate for Zotero 是读英文文献时最常用的工具，选中句子就能翻译，基本不会打断阅读。

第三步才是 AI。llm-for-zotero 适合边读边问，AI Butler 适合批量生成第一版论文笔记，Garden 用来降低模型配置门槛，Zotero MCP 则把 Zotero 文献库开放给外部 AI 工具。

所以我不建议一开始就追求“AI 全家桶”。新用户可以先把同步、备份和插件管理搭好，再装 Translate、Ethereal Style 这类每天都会用到的插件。等自己的阅读流程稳定了，再根据需要选择 llm-for-zotero、AI Butler 或 Zotero MCP。否则很容易出现一种情况：AI 总结生成了很多，但文献库本身没整理好，最后既没有形成稳定阅读习惯，也没有留下真正可复用的知识。
