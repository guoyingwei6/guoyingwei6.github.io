---
created: 2026-09-09
updated: 2026-09-09
mp_status: published
mp_publish_date: 2026-09-11
site_publish: true
---

>用 smartpca 给牛做群体结构分析，输入明明包含 29 条常染色体，程序也正常跑完，实际参与 PCA 的却可能只有前 22 条。
>
>剩下的 7 条去哪了？
>
>问题可能不在数据，也不在格式转换，而在一个没有写进配置文件的参数：**`numchrom`**。


![](https://picbed.guoyingwei.top/2026/09/20260910202450972.png)




## 不写染色体数量，软件默认按人来处理

smartpca 是 EIGENSOFT 中用于主成分分析的程序。它的 `numchrom` 参数表示常染色体数量，默认值是 **22**。

软件将 `numchrom + 1` 视为 X 染色体，而 `noxdata` 默认是 `YES`，会排除 X 染色体。编号大于 `numchrom + 1` 的染色体也会被排除。

对于以数字 1–29 编码的牛常染色体，如果没有修改这些默认设置，处理结果就是：

| 牛的染色体编号 | 默认处理方式 |
|---|---|
| 1–22 | 保留，通过染色体筛选 |
| 23 | 被当作 X 染色体，排除 |
| 24–29 | 超过默认允许的编号范围，排除 |

**不是前 23 条，而是前 22 条。**

这种情况下，程序不一定报错，因为它是在按照自己的默认规则筛选数据。即使能够正常生成 PCA 结果，也不代表所有输入染色体都参与了分析。

还有一点容易忽略：在 PLINK 命令中使用了 `--cow`，不等于后面的 smartpca 也知道分析对象是牛。不同软件之间不会自动继承这个物种设置。

## 怎么解决？明确写上 `numchrom`

如果分析的是牛的 29 条常染色体，在 smartpca 参数文件中加入：

```text
numchrom: 29
```

这样，1–29 号就会按常染色体处理，编号 30 才是软件认定的 X 染色体。

如果采用 `convertf → smartpca` 的流程，**两份参数文件都应明确设置 `numchrom: 29`**，避免转换和分析环节使用不一致的染色体规则。

如果直接用 smartpca 读取 PLINK 二进制文件，则在 smartpca 的参数文件中设置即可。

注意：参数应在对应步骤运行前设置。假如转换后的数据已经缺少某些染色体，只在 PCA 配置里补上参数，并不能恢复这些数据，需要从包含完整染色体的输入重新处理。

其他物种不要直接照抄 29。应根据参考基因组和输入文件，确认常染色体数量及染色体编码；`numchrom` 不是把文件里最大的数字填进去就行。

## 另一个容易忽略的默认值：自动删除离群样本

做多品种、远缘群体的 PCA，还应注意：

```text
numoutlieriter
```

它控制离群样本剔除的最大迭代次数，默认值为 **5**。没有主动设置，程序也可能自动移除主成分空间中的极端样本。

但距离其他群体很远，不一定意味着样本质量差，也可能恰好反映真实的遗传分化。

如果目的是先观察全部样本的群体结构，可以关闭自动剔除：

```text
numoutlieriter: 0
```

是否排除某个个体，再结合样本质量和研究目的判断。这个设置不替代质量控制，只是避免程序根据 PCA 位置直接替你决定删谁。

## 非人类物种的群体 PCA，可以这样设置

对于以 1–29 编码的牛常染色体、希望保留全部样本观察结构并输出前 20 个 PC 的分析，可在 smartpca 参数文件中明确写入：

```text
genotypename: autosomes.ABCDmerge.gtcheck_dedup.cleanID.prune.extract.bed
snpname: autosomes.ABCDmerge.gtcheck_dedup.cleanID.prune.extract.bim
indivname: pca.pedind
evecoutname: autosomes.10496.pruned.evec
evaloutname: autosomes.10496.pruned.eval
familynames: NO
altnormstyle: NO
numthreads: 8
fastmode: NO

numoutevec: 20
numoutlieriter: 0
numchrom: 29
```

其中，后三项分别解决三个问题：**哪些染色体参与分析、是否自动剔除离群样本、输出多少个主成分。**

补齐输入和输出文件路径后，运行：

```bash
smartpca -p pca.conf
```

给非人类物种做 PCA，别直接套用默认参数。先把染色体规则写清楚，再决定是否启用自动离群剔除。
