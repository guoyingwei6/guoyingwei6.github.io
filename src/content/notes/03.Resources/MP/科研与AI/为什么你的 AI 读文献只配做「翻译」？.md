---
mp_status: published
mp_publish_date: 2026-06-14
site_publish: true
---

> 同样是让 AI 读文献，为什么有人只拿到一段摘要翻译，有人能拿到逐图解读 + 相关性分析 + 批判性讨论？区别不在模型，在一个很多人不知道的设置。



我花了几周时间把自己的文献阅读方法写成 skill，让 Claude 按步骤逐图解读。效果不错，就是每次要切出 Zotero。直到发现 LLM for Zotero——AI 直接长在文献旁边了。


![image.png](https://picbed.guoyingwei.top/2026/06/20260613184846858.png)


聊天窗口能独立拖出来。我两个屏幕，一个看文献，另一个放聊天窗口：

![image.png](https://picbed.guoyingwei.top/2026/06/20260613185552625.png)


## 插件功能

说三个我实际在用的功能。

### 1. 聊天与文献解读
打开文献，右边自动关联上它。问什么问题都基于这篇文献的内容回答，不用手动复制粘贴 PDF。
![image.png](https://picbed.guoyingwei.top/2026/06/20260613190503829.png)

还有 Library Chat 模式——把整个 Zotero 库当上下文，适合检索信息或写综述，让它总结某个目录下所有文献的异同点或发展脉络。

![image.png](https://picbed.guoyingwei.top/2026/06/20260613190722257.png)

插件的实现原理挺聪明：不是直接把 PDF 喂给模型，而是用 MinerU 把 PDF 解析成 Markdown、图片和公式。省 token。

![image.png](https://picbed.guoyingwei.top/2026/06/20260613191254634.png)


### 2. 自定义skill定制化文献解读

插件内置了几个常用 skill：分析图表、多篇比较、综述、笔记等等。

重点在自定义 skill。我在 Claude 里用的文献解读 skill 可以直接搬进来，让它按自己的方式解读——解释疑难概念、讨论跟研究的相关性。

![image.png](https://picbed.guoyingwei.top/2026/06/20260613191552011.png)

我现在用的是 literature mentor，反复改了好几轮。逻辑很简单：先总览，再逐图分析。**一篇文章最值钱的部分就是结果，图表就是结果的高度浓缩。作者只会把最核心的结果放进图表里。** 所以我把 skill 设计成以图驱动——一张一张讲过去。这个改天单独写一篇。

![image.png](https://picbed.guoyingwei.top/2026/06/20260613192202230.png)


### 3. 使用Agent模式操作文献库


除了读文献，插件还能当助手用。打开 Agent 模式，它能帮你整理文献列表、加标签、挪目录。

简单说就是增删改查，敏感操作会先问你同不同意。

![image.png](https://picbed.guoyingwei.top/2026/06/20260613190946815.png)


## 安装使用

### 安装

去插件 GitHub 仓库（https://github.com/yilewang/llm-for-zotero）下载 XPI 文件，Zotero 里装一下就行。

### 配置

装好后在设置里填 API。支持很多模型供应商，我推荐 DeepSeek——便宜，中文表达能力我个人觉得比国外两家强。

![image.png](https://picbed.guoyingwei.top/2026/06/20260613192559334.png)

去 DeepSeek 官网充点钱，拿 API 填进去，就能在插件里直接聊天了。

## 总结

这套工作流的核心就三样：LLM for Zotero 插件 + DeepSeek + 自定义 skill。组合起来能做到像导师一样，帮你一篇篇读、一点点想、再和自己的研究方向对起来看。
