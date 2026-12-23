---
mp_status: published
mp_publish_date: 2026-09-02
site_publish: true
---

在做群体遗传学或 GWAS 分析时，把 **VCF 转换为 PLINK 格式（.bed/.bim/.fam）** 是家常便饭。

但如果不加额外参数直接转换，有两个非常隐蔽又头疼的痛点：

1. **等位基因顺序被翻转**：VCF 严格基于参考基因组（REF 为参考，ALT 为变异）；而 PLINK 默认基于样本等位基因频率（Major / Minor），导入时会按频率重排 A1/A2。两套系统一旦混淆，后续做 GWAS 效应值方向（Beta/OR）或者 PRS 计算极易出错。
2. **缺失 SNP ID 导致后续报错**：很多流程生成的 VCF（比如 GATK 出来的 raw SNP），ID 列默认都是 `.`。转成 PLINK 后第二列全是 `.`，后续做 LD 剪枝（`--indep-pairwise`）或提取位点时直接报错。

以前处理这两个问题，通常是在转完后用 `awk` 脚本把 ID 刷一遍（`$2=$1"_"$4`），再去小心核对等位基因。其实，**PLINK 1.9 自带的两个内置参数就能一步完美解决**。

---

## 核心解决命令

直接在转格式时加入 `--keep-allele-order` 和 `--set-missing-var-ids`：

```bash
plink \
  --vcf cohort.filtered.vcf.gz \
  --double-id \
  --keep-allele-order \
  --set-missing-var-ids @_# \
  --make-bed \
  --out cohort.clean
```

---

## 参数详解

### 1. `--keep-allele-order`：锁定等位基因顺序

- **默认行为**：PLINK 默认会把**次等位基因（Minor Allele，频率较低的）**强制设为 A1。
- **添加该参数后**：PLINK 不会按频率强行对调等位基因，而是忠实保持 VCF 的原始定义——通常对应 **A1 = ALT（变异等位基因），A2 = REF（参考等位基因）**。
- **适用场景**：后续需要与 GWAS 汇总统计数据（Summary Statistics）对齐、计算多基因风险评分（PRS）、或保证效应等位基因一致性时**必加**。

### 2. `--set-missing-var-ids @_#`：自动规范化缺失 ID

- **默认行为**：如果 VCF 的 ID 列为 `.`，PLINK 的 `.bim` 文件第二列也会是 `.`，导致位点无法唯一索引。
- **参数规则**：使用占位符自动重命名缺失位点：
  - `@` 代表染色体号（Chromosome）
  - `#` 代表物理位置（Base-pair position）
  - `$1` / `$2` 分别代表两个等位基因（如果需要更精确防重名，可用 `@_#_\$1_\$2`）
- **效果**：原本 ID 为 `.` 的位点，会被自动重构为 `5_31647` 这种标准的 `Chr_Pos` 格式，彻底告别额外的 `awk` 处理步骤。

### 3. `--double-id`（顺带小贴士）

VCF 样本名通常只有一个 ID，而 PLINK 默认要求 `FID`（家系ID）和 `IID`（个体ID）。加了 `--double-id`，PLINK 就会自动把样本名同时赋给 FID 和 IID，省去手动准备 sample 映射表的麻烦。

---

## 总结备忘

> [!summary]
> **一句话速记：**  
> - **`--keep-allele-order`**：别按频率乱翻转，认准 VCF 的 REF/ALT；  
> - **`--set-missing-var-ids @_#`**：缺失 ID 自动拼成 `染色体_位置`，分析不再断流。
