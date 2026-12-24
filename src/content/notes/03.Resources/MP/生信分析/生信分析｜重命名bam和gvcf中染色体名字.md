---
mp_status: published
created: 2026-07-13
mp_publish_date: 2026-08-12
site_publish: true
---
![](https://picbed.guoyingwei.top/2026/07/20260714090533813.png)

---

直接从 NCBI 下载的参考基因组，FASTA 里的染色体名是 `NC_037328.1`、`NC_037329.1` 这类 RefSeq accession，不是 `1`、`2`、`3`、`X`、`Y`、`MT`。mapping 之前没改名的话，BAM 和 GVCF 也会沿用 `NC_*`。

等合并多个来源的数据时——有的样本用数字名、有的用 `NC_*`——GATK 报 dictionary mismatch，bcftools 报 contig order 不一致，这时候才意识到需要统一染色体名。

序列本身没变，只改名字不需要重跑 mapping 和 calling。下面分三种情况：mapping 前改参考基因组（推荐）、已有 BAM 怎么改、已有 GVCF 怎么改。

---

## 映射表准备

三种方法的共同前提是一张映射表，两列：第一列是目标染色体名，第二列是原始 contig 名。

```text
1   NC_037328.1
2   NC_037329.1
3   NC_037330.1
...
X   NC_037357.1
Y   NC_082638.1
MT  NC_006853.1
```

UCD2.0 参考基因组的映射表在：

```bash
/gpfs/hpc/home/chenyan_group/guoyingwei/project/Reference/UCD2.0/chr_name
```

不同参考基因组对应的映射关系不同，需要自己从 refseq 或基因组数据库整理。映射表里没出现的 contig 名保持原样。

---

## 方法一：mapping 前改名（推荐）

最推荐的做法是在 mapping 之前就把参考基因组 FASTA 的染色体名改好。这样后续生成的 BAM、GVCF、VCF、索引文件和 sequence dictionary 都会天然使用统一的染色体名，不需要事后再补救。

一行 awk 命令完成 FASTA header 替换：

```bash
ref=/path/to/GCF_002263795.3_ARS-UCD2.0_genomic.fna
chr_name=/path/to/chr_name
out=/path/to/GCF_002263795.3_ARS-UCD2.0_genomic.rename.fna

awk 'ARGIND==1{m[$2]=$1;next} /^>/{name=substr($1,2); if(name in m){sub(/^>[^ ]+/,">"m[name])}} {print}' "$chr_name" "$ref" > "$out"
```

这条命令做了什么：

- 读取 `chr_name`，建立 `NC_037328.1 → 1` 的映射关系。
- 遇到 FASTA header 行（以 `>` 开头），只替换 header 的第一个名字，不触碰后面的描述信息。
- 序列本身不做任何改动。
- 映射表里没有的 contig 名保持不变。

生成后用 `grep` 检查：

```bash
grep '^>' GCF_002263795.3_ARS-UCD2.0_genomic.rename.fna | head
grep '^>' GCF_002263795.3_ARS-UCD2.0_genomic.rename.fna | tail
```

改名后必须重新建立索引和 sequence dictionary，否则 samtools 和 GATK 找不到新名称：

```bash
samtools faidx GCF_002263795.3_ARS-UCD2.0_genomic.rename.fna

gatk CreateSequenceDictionary \
    -R GCF_002263795.3_ARS-UCD2.0_genomic.rename.fna \
    -O GCF_002263795.3_ARS-UCD2.0_genomic.rename.dict
```

没有 GATK 也可以用 Picard 的 `CreateSequenceDictionary`。

---

## 方法二：已有 BAM 的事后补救

BAM 文件里，每条 read 记录引用的是 header 中 `@SQ SN:` 字段的 contig index，而不是名字本身。所以只改 BAM header 里的 `@SQ SN:` 字段就能完成重命名，数据部分不需要动。

核心命令是 `samtools reheader`。先用映射表生成新的 header，再喂给 reheader：

```bash
chr_name=/path/to/chr_name
bam=/path/to/sample.sorted.dedup.bam
out_bam=/path/to/out/sample.rename.sorted.dedup.bam

samtools view -H "$bam" \
| awk -v OFS='\t' 'ARGIND==1{m[$2]=$1;next}
    /^@SQ/{for(i=1;i<=NF;i++) if($i~/^SN:/){old=substr($i,4); if(old in m)$i="SN:"m[old]}}
    {print}' "$chr_name" - \
| samtools reheader - "$bam" > "$out_bam"

samtools index "$out_bam"
```

关键逻辑在 awk 那段：

- `ARGIND==1`：处理第一个文件（`chr_name`），建立映射 `m[原始名] = 新名`。
- `/^@SQ/`：遇到 BAM header 中的 contig 定义行，遍历每个字段，匹配到 `SN:` 开头时，取出旧名字查映射，如果命中就替换。
- 其他行原样输出。

改完后必须重建 `.bai` 索引，否则后续工具报错。

---

## 方法三：已有 GVCF 的事后补救

GVCF/VCF 不能只改 header——数据行第一列的 CHROM 字段也是原始染色体名，需要同步替换。用 `bcftools annotate --rename-chrs`。

先根据映射表生成 bcftools 需要的格式（旧名在前、新名在后）：

```bash
chr_name=/path/to/chr_name
map=/path/to/chr_rename.map

awk '{print $2"\t"$1}' "$chr_name" > "$map"
```

映射文件内容：

```text
NC_037328.1    1
NC_037329.1    2
...
```

然后替换：

```bash
bcftools annotate --rename-chrs "$map" -Oz -o sample.rename.gvcf.gz sample.gvcf.gz

bcftools index -f -t sample.rename.gvcf.gz
```

`-Oz` 表示输出压缩的 VCF 格式。改完后同样必须重建 `.tbi` 索引。

---

## 批量处理

实际场景通常是几百个样本。下面用 SLURM array job 举例。

### BAM 批量

`bam_list` 是一个两列的路径表，格式为 `sample_id\tabsolute_path`。先测试第一个样本：

```bash
chr_name=/path/to/chr_name
bam_list=/path/to/bam_path1
out_root=/path/to/output

while read -r sm bam; do
    out_dir="${out_root}/${sm}"
    mkdir -p "$out_dir"
    out_bam="${out_dir}/$(basename "$bam")"

    samtools view -H "$bam" \
    | awk -v OFS='\t' 'ARGIND==1{m[$2]=$1;next} /^@SQ/{for(i=1;i<=NF;i++) if($i~/^SN:/){old=substr($i,4); if(old in m)$i="SN:"m[old]}} {print}' "$chr_name" - \
    | samtools reheader - "$bam" > "$out_bam"

    samtools index "$out_bam"
    bam_dir=$(dirname "$bam")
    for f in "$bam_dir/$sm.flagstat" "$bam_dir/$sm.fq.metrics" "$bam_dir/$sm.bam.metrics"; do
        [ -e "$f" ] && cp -v "$f" "$out_dir"/ || echo "WARN not found: $f"
    done
done < <(head -1 "$bam_list")
```

测试通过后用 array job 全量提交：

```bash
n=$(wc -l < "$bam_list")
log_dir="${out_root}/logs"
mkdir -p "$log_dir"

sbatch --array=1-${n}%20 -J rechr_bam \
    -o "${log_dir}/rechr_%A_%a.out" \
    -e "${log_dir}/rechr_%A_%a.err" \
    --account=chenyan_group -p fat -c 2 -N 1 --mem=512G \
    --wrap "line=\$(sed -n \"\${SLURM_ARRAY_TASK_ID}p\" '$bam_list'); \
            sm=\$(echo \"\$line\" | awk '{print \$1}'); \
            bam=\$(echo \"\$line\" | awk '{print \$2}'); \
            out_dir='$out_root'/\"\$sm\"; \
            mkdir -p \"\$out_dir\"; \
            out_bam=\"\$out_dir/\$(basename \"\$bam\")\"; \
            samtools view -H \"\$bam\" | awk -v OFS='\\t' 'ARGIND==1{m[\$2]=\$1;next} /^@SQ/{for(i=1;i<=NF;i++) if(\$i~/^SN:/){old=substr(\$i,4); if(old in m)\$i=\"SN:\"m[old]}} {print}' '$chr_name' - | samtools reheader - \"\$bam\" > \"\$out_bam\" && samtools index \"\$out_bam\""
```

`%20` 控制并发数，集群压力大时改成 `%10`。

### GVCF 批量

```bash
n=$(wc -l < "$gvcf_list")
log_dir="${out_root}/logs"
map="${out_root}/chr_rename.map"
mkdir -p "$log_dir"

awk '{print $2"\t"$1}' "$chr_name" > "$map"

sbatch --array=1-${n}%20 -J rechr_gvcf \
    -o "${log_dir}/rechr_gvcf_%A_%a.out" \
    -e "${log_dir}/rechr_gvcf_%A_%a.err" \
    --account=chenyan_group -p fat -c 2 -N 1 --mem=512G \
    --wrap "line=\$(sed -n \"\${SLURM_ARRAY_TASK_ID}p\" '$gvcf_list'); \
            sm=\$(echo \"\$line\" | awk '{print \$1}'); \
            gvcf=\$(echo \"\$line\" | awk '{print \$2}'); \
            out_dir='$out_root'/\"\$sm\"; \
            mkdir -p \"\$out_dir\"; \
            out_gvcf=\"\$out_dir/\$(basename \"\$gvcf\")\"; \
            bcftools annotate --rename-chrs '$map' -Oz -o \"\$out_gvcf\" \"\$gvcf\" && bcftools index -f -t \"\$out_gvcf\""
```

---

## 验证

### BAM

检查 header：

```bash
samtools view -H sample.rename.sorted.dedup.bam | grep '^@SQ' | head
```

确认旧的 `NC_*` 名称没有残留：

```bash
samtools view -H sample.rename.sorted.dedup.bam | grep -E 'NC_037328.1|NC_037329.1|NC_037330.1|NC_037357.1|NC_082638.1|NC_006853.1'
```

这条没有输出就是对的。再用新染色体名随机取样验证 header 和 index 是否一致：

```bash
samtools view sample.rename.sorted.dedup.bam 1:1-100000 | head
```

能正常输出 reads 说明改名成功了。

### GVCF

检查 header：

```bash
bcftools view -h sample.rename.gvcf.gz | grep '^##contig' | head
```

应该看到 `##contig=<ID=1,...`，而不是 `##contig=<ID=NC_037328.1,...`。再检查数据行和索引：

```bash
bcftools view -H sample.rename.gvcf.gz | head
bcftools view sample.rename.gvcf.gz 1:1-100000 | head
```

---

## 几个容易踩的坑

1. **不要用 `sed` 全文件替换**。BAM 是二进制文件，`sed` 会损坏数据。GVCF/VCF 虽然可读，但容易误替换非染色体字段（比如注释里的文本恰好包含 `NC_`）。

2. **改完必须重建索引**。BAM 改完重建 `.bai`，GVCF 改完重建 `.tbi`。忘记这一步会导致后续工具读不到文件。

3. **命令开头不要带 `#`**。如果整行以 `# chr_name=...` 开头，shell 会把它当作注释忽略，不会执行。

4. **reference FASTA、`.fai`、`.dict` 必须是同一套染色体名**。后续用 GATK、GenomicsDBImport、CombineGVCFs 时，这些文件会做一致性检查，不匹配直接报错。

5. **序列变化过就不能硬改名字**。如果参考基因组的序列、长度或顺序发生了变化，改名字只是掩盖问题，应该重新 mapping/calling。

6. **`bcftools reheader` 不是正确工具**。替换 VCF/GVCF 染色体名应该用 `bcftools annotate --rename-chrs`，`reheader` 只改 header 不动数据行。

---

## 小结

| 场景 | 工具 | 改什么 | 输出 |
|------|------|--------|------|
| mapping 前 | `awk` | FASTA header | 改名后的 FASTA + 重新建 index/dict |
| 已有 BAM | `samtools reheader` | `@SQ SN:` 字段 | 新 BAM + `.bai` |
| 已有 GVCF | `bcftools annotate --rename-chrs` | header + CHROM 列 | 新 GVCF + `.tbi` |

能提前在参考基因组层面统一名称是最好的。如果数据已经跑完了，BAM 用 `samtools reheader`、GVCF 用 `bcftools annotate --rename-chrs`，都能在不重跑 mapping/calling 的前提下完成重命名。
